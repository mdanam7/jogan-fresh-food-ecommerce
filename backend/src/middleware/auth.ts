import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { one } from '../db';
import { HttpError } from '../utils/errors';

export type Role = 'customer' | 'seller' | 'admin';
export interface AuthUser { id: number; role: Role; name: string; email: string; phone: string | null }
declare global { namespace Express { interface Request { user?: AuthUser } } }

export const COOKIE = 'jogan_token';

export function signToken(userId: number, tokenVersion: number) {
  return jwt.sign({ sub: String(userId), tv: tokenVersion }, env.jwtSecret, { expiresIn: '7d' });
}
export function setAuthCookie(res: Response, userId: number, tokenVersion: number) {
  res.cookie(COOKIE, signToken(userId, tokenVersion), {
    httpOnly: true, secure: env.cookieSecure, sameSite: 'lax', maxAge: 7 * 24 * 3600 * 1000, path: '/',
  });
}
export const clearAuthCookie = (res: Response) => res.clearCookie(COOKIE, { path: '/' });

/** Verifies a JWT and re-checks the account (active + token_version) so logout invalidates sessions. */
export async function userFromToken(token?: string): Promise<AuthUser | null> {
  if (!token) return null;
  try {
    const p = jwt.verify(token, env.jwtSecret) as unknown as { sub: string; tv: number };
    const u = await one<any>('SELECT id, role, name, email, phone, is_active, token_version FROM users WHERE id = ?', [Number(p.sub)]);
    if (!u || !u.is_active || u.token_version !== p.tv) return null;
    return { id: u.id, role: u.role, name: u.name, email: u.email, phone: u.phone };
  } catch { return null; }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const u = await userFromToken(req.cookies?.[COOKIE]);
    if (!u) throw new HttpError(401, 'অনুগ্রহ করে লগইন করুন', 'UNAUTHENTICATED');
    req.user = u;
    next();
  } catch (e) { next(e); }
}
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try { req.user = (await userFromToken(req.cookies?.[COOKIE])) ?? undefined; next(); } catch (e) { next(e); }
}
export const requireRole = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(new HttpError(401, 'অনুগ্রহ করে লগইন করুন', 'UNAUTHENTICATED'));
  if (!roles.includes(req.user.role)) return next(new HttpError(403, 'এই কাজের অনুমতি নেই', 'FORBIDDEN'));
  next();
};

/** CSRF defence in depth (on top of SameSite=Lax + strict CORS): state-changing requests must come from our client. */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  const ok = origin ? origin === env.clientUrl : req.get('x-requested-with') === 'JOGAN';
  if (!ok && !env.isTest) return next(new HttpError(403, 'অনুরোধটি অনুমোদিত নয়', 'CSRF'));
  next();
}
