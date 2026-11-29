import { NextRequest, NextResponse } from 'next/server';
import { createNonce, getLoginUrl, getStateCookieName, stateCookieOptions } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const nonce = createNonce();
  const response = NextResponse.redirect(getLoginUrl(request, nonce));
  response.cookies.set(getStateCookieName(), nonce, stateCookieOptions());
  return response;
}
