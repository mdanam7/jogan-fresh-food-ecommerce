import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { exec, one } from '../db';
import { authenticate, clearAuthCookie, setAuthCookie } from '../middleware/auth';
import { asyncHandler, HttpError } from '../utils/errors';
import { email, password, phone } from '../utils/validators';
import { env } from '../config/env';

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: env.isTest ? 1000 : 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'RATE_LIMIT', message: 'অনেকবার চেষ্টা করা হয়েছে, ১৫ মিনিট পর আবার চেষ্টা করুন' } });

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);
const publicUser = (u: any) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

const registerSchema = z.object({
  name: z.string().trim().min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে').max(80),
  email, phone, password,
});

router.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const b = registerSchema.parse(req.body);
  const hash = await bcrypt.hash(b.password, 12);
  let userId: number;
  try {
    userId = (await exec('INSERT INTO users(role,name,email,phone,password_hash) VALUES("customer",?,?,?,?)', [b.name, b.email, b.phone, hash])).insertId;
  } catch (e: any) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট আছে', 'EMAIL_TAKEN');
    throw e;
  }
  await exec('INSERT INTO customer_profiles(user_id) VALUES(?)', [userId]);
  await exec('INSERT INTO carts(user_id) VALUES(?)', [userId]);
  setAuthCookie(res, userId, 0);
  res.status(201).json({ user: publicUser({ id: userId, role: 'customer', ...b }) });
}));

const MAX_FAILS = 5;
router.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const b = z.object({ email, password: z.string().min(1).max(72) }).parse(req.body);
  const u = await one<any>('SELECT * FROM users WHERE email = ?', [b.email]);
  const generic = new HttpError(401, 'ইমেইল বা পাসওয়ার্ড সঠিক নয়', 'INVALID_CREDENTIALS');
  if (!u) { await bcrypt.compare(b.password, DUMMY_HASH); throw generic; }       // constant-ish time
  if (u.locked_until && new Date(u.locked_until) > new Date()) throw new HttpError(423, 'অ্যাকাউন্ট সাময়িকভাবে লক করা হয়েছে, ১৫ মিনিট পর চেষ্টা করুন', 'LOCKED');
  const ok = await bcrypt.compare(b.password, u.password_hash);
  if (!ok) {
    const fails = u.failed_logins + 1;
    await exec('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?',
      [fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? new Date(Date.now() + 15 * 60 * 1000) : null, u.id]);
    throw generic;
  }
  if (!u.is_active) throw new HttpError(403, 'আপনার অ্যাকাউন্টটি বন্ধ করা আছে', 'DISABLED');
  await exec('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = UTC_TIMESTAMP() WHERE id = ?', [u.id]);
  setAuthCookie(res, u.id, u.token_version);
  res.json({ user: publicUser(u) });
}));

/** Logout bumps token_version, which invalidates this token (and any other copy of it) server-side. */
router.post('/logout', authenticate, asyncHandler(async (req, res) => {
  await exec('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [req.user!.id]);
  clearAuthCookie(res);
  res.json({ ok: true });
}));

router.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user!) }));

export default router;
