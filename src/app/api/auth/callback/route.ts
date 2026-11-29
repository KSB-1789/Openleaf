import { NextRequest, NextResponse } from 'next/server';
import {
  createSession,
  exchangeCode,
  getPublicOrigin,
  getStateCookieName,
  sessionCookieOptions,
  stateCookieOptions,
} from '@/lib/auth';
import { ensureOpenleafSchema, getDb } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const state = request.nextUrl.searchParams.get('state');
  const expectedNonce = request.cookies.get(getStateCookieName())?.value;
  if (!code || !state || !expectedNonce) {
    return NextResponse.redirect(new URL('/app?auth=error', request.url));
  }

  let stateData: { redirectUri?: string; nonce?: string };
  try {
    stateData = JSON.parse(Buffer.from(state, 'base64url').toString('utf8')) as { redirectUri?: string; nonce?: string };
  } catch {
    return NextResponse.redirect(new URL('/app?auth=error', request.url));
  }
  const redirectUri = `${getPublicOrigin(request)}/api/auth/callback`;
  if (stateData.nonce !== expectedNonce || stateData.redirectUri !== redirectUri) {
    return NextResponse.redirect(new URL('/app?auth=error', request.url));
  }

  try {
    const user = await exchangeCode(code, redirectUri);
    await ensureOpenleafSchema();
    await getDb().query(
      `INSERT INTO openleaf_users (open_id, display_name, email)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), email = VALUES(email)`,
      [user.openId, user.name, user.email]
    );
    const response = NextResponse.redirect(new URL('/app?auth=signed-in', request.url));
    response.cookies.set('webdev_app_session', createSession(user), sessionCookieOptions());
    response.cookies.set(getStateCookieName(), '', { ...stateCookieOptions(), maxAge: 0 });
    return response;
  } catch {
    return NextResponse.redirect(new URL('/app?auth=error', request.url));
  }
}
