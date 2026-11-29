import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

export const SESSION_COOKIE = 'webdev_app_session';
const STATE_COOKIE = 'openleaf_oauth_state';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

type SessionUser = {
  openId: string;
  name: string;
  email: string | null;
};

type SessionPayload = SessionUser & {
  iat: number;
  exp: number;
  appId: string;
};

function base64Url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}

function decodeJson<T>(value: string): T | null {
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function secret(): string {
  return process.env.MANUS_JWT_SECRET || '';
}

function sign(value: string): string {
  return base64Url(createHmac('sha256', secret()).update(value).digest());
}

function sameSignature(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function appId(): string {
  return process.env.MANUS_PROJECT_ID || '';
}

function publicOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https';
  return forwardedHost ? `${forwardedProto}://${forwardedHost}` : new URL(request.url).origin;
}

export function getLoginUrl(request: NextRequest, nonce: string): string {
  const portal = process.env.MANUS_OAUTH_PORTAL_URL;
  const clientId = process.env.MANUS_PROJECT_ID;
  if (!portal || !clientId) throw new Error('Openleaf login is not configured for this project.');
  const redirectUri = `${publicOrigin(request)}/api/auth/callback`;
  const state = base64Url(JSON.stringify({ redirectUri, nonce }));
  const params = new URLSearchParams({
    appId: clientId,
    redirectUri,
    state,
    responseType: 'code',
  });
  return `${portal.replace(/\/$/, '')}/app-auth?${params.toString()}`;
}

export function createNonce(): string {
  return base64Url(`${Date.now()}:${Math.random()}:${process.env.MANUS_PROJECT_ID || 'openleaf'}`);
}

export function stateCookieOptions(maxAge = 600) {
  return {
    httpOnly: true,
    sameSite: 'none' as const,
    secure: true,
    path: '/',
    maxAge,
  };
}

export function sessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: 'none' as const,
    secure: true,
    path: '/',
    maxAge,
  };
}

export function createSession(user: SessionUser): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = { ...user, iat: now, exp: now + SESSION_TTL_SECONDS, appId: appId() };
  const encoded = base64Url(JSON.stringify(payload));
  return `${encoded}.${sign(encoded)}`;
}

function userFromPayload(payload: Partial<SessionPayload>): SessionUser | null {
  if (!payload.openId || typeof payload.openId !== 'string') return null;
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
  if (payload.appId && appId() && payload.appId !== appId()) return null;
  return {
    openId: payload.openId,
    name: typeof payload.name === 'string' && payload.name ? payload.name : 'Openleaf user',
    email: typeof payload.email === 'string' ? payload.email : null,
  };
}

function verifyAppSession(raw: string | undefined): SessionUser | null {
  if (!raw || !secret()) return null;
  const parts = raw.split('.');
  if (parts.length === 2) {
    const [encoded, signature] = parts;
    if (!sameSignature(sign(encoded), signature)) return null;
    return userFromPayload(decodeJson<SessionPayload>(encoded) || {});
  }
  if (parts.length === 3) {
    const [header, payload, signature] = parts;
    const headerJson = decodeJson<{ alg?: string; typ?: string }>(header);
    if (headerJson?.alg !== 'HS256' || !sameSignature(sign(`${header}.${payload}`), signature)) return null;
    const claims = decodeJson<{ sub?: string; openId?: string; name?: string; email?: string; exp?: number; appId?: string }>(payload);
    return userFromPayload({
      openId: claims?.openId || claims?.sub,
      name: claims?.name,
      email: claims?.email,
      exp: claims?.exp,
      appId: claims?.appId,
    });
  }
  return null;
}

export async function getCurrentUser(request?: NextRequest): Promise<SessionUser | null> {
  const raw = request
    ? request.cookies.get(SESSION_COOKIE)?.value
    : (await cookies()).get(SESSION_COOKIE)?.value;
  const localUser = verifyAppSession(raw);
  if (localUser) return localUser;

  // Preview and non-public deployments may provide a gateway JWT. Resolve its identity once
  // and let the caller persist/authorize it through the same application user model.
  if (raw?.split('.').length === 3 && process.env.MANUS_OAUTH_API_URL && process.env.MANUS_PROJECT_ID) {
    const res = await fetch(`${process.env.MANUS_OAUTH_API_URL}/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jwtToken: raw, projectId: process.env.MANUS_PROJECT_ID }),
      cache: 'no-store',
    }).catch(() => null);
    if (res?.ok) {
      const data = (await res.json().catch(() => ({}))) as { openId?: string; name?: string; email?: string };
      if (data.openId) return { openId: data.openId, name: data.name || 'Openleaf user', email: data.email || null };
    }
  }
  return null;
}

export function getStateCookieName(): string {
  return STATE_COOKIE;
}

export function getPublicOrigin(request: NextRequest): string {
  return publicOrigin(request);
}

export async function exchangeCode(code: string, redirectUri: string): Promise<SessionUser> {
  const apiUrl = process.env.MANUS_OAUTH_API_URL;
  const clientId = process.env.MANUS_PROJECT_ID;
  if (!apiUrl || !clientId) throw new Error('Openleaf login is not configured for this project.');
  const tokenRes = await fetch(`${apiUrl}/webdev.v1.WebDevAuthPublicService/ExchangeToken`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ clientId, grantType: 'authorization_code', code, redirectUri }),
    cache: 'no-store',
  });
  if (!tokenRes.ok) throw new Error('Openleaf could not complete the login exchange.');
  const token = (await tokenRes.json()) as { accessToken?: string };
  if (!token.accessToken) throw new Error('Openleaf did not receive a login token.');
  const userRes = await fetch(`${apiUrl}/webdev.v1.WebDevAuthPublicService/GetUserInfo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ accessToken: token.accessToken }),
    cache: 'no-store',
  });
  if (!userRes.ok) throw new Error('Openleaf could not load your account.');
  const user = (await userRes.json()) as { openId?: string; name?: string; email?: string };
  if (!user.openId) throw new Error('Openleaf received an invalid account identity.');
  return { openId: user.openId, name: user.name || user.email || 'Openleaf user', email: user.email || null };
}
