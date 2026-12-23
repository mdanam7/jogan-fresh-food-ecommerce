import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { exec, one, query, tx } from '../db';
import { authenticate, requireRole } from '../middleware/auth';
import { asyncHandler, bad, HttpError, notFound } from '../utils/errors';
import { email, id, limit, page, password, phone } from '../utils/validators';

const router = Router();
router.use(authenticate, requireRole('admin'));

router.get('/users', asyncHandler(async (req, res) => {
  const f = z.object({ role: z.enum(['customer', 'seller', 'admin']).optional(), q: z.string().trim().max(60).optional(), page, limit: limit(100, 20) }).parse(req.query);
  const where: string[] = []; const params: any[] = [];
  if (f.role) { where.push('u.role = ?'); params.push(f.role); }
  if (f.q) { where.push('(u.name LIKE ? OR u.email LIKE ?)'); params.push(`%${f.q}%`, `%${f.q}%`); }
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = (await one<any>(`SELECT COUNT(*) n FROM users u ${W}`, params))!.n;
  const items = await query(`SELECT u.id, u.role, u.name, u.email, u.phone, u.is_active, u.created_at, sp.shop_name FROM users u LEFT JOIN seller_profiles sp ON sp.user_id = u.id ${W} ORDER BY u.id DESC LIMIT ? OFFSET ?`, [...params, f.limit, (f.page - 1) * f.limit]);
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / f.limit)) });
}));

router.post('/sellers', asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().trim().min(2).max(80), email, phone, password, shopName: z.string().trim().min(2).max(120), description: z.string().trim().max(500).optional() }).parse(req.body);
  const hash = await bcrypt.hash(b.password, 12);
  const uid = await tx(async (c) => {
    const r = await exec('INSERT INTO users(role,name,email,phone,password_hash) VALUES("seller",?,?,?,?)', [b.name, b.email, b.phone, hash], c);
    await exec('INSERT INTO seller_profiles(user_id,shop_name,description) VALUES(?,?,?)', [r.insertId, b.shopName, b.description ?? null], c);
    return r.insertId;
  }).catch((e) => { if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'এই ইমেইল ইতিমধ্যে ব্যবহৃত', 'EMAIL_TAKEN'); throw e; });
  res.status(201).json({ id: uid });
}));

router.patch('/users/:id/active', asyncHandler(async (req, res) => {
  const uid = id.parse(req.params.id); const b = z.object({ isActive: z.boolean() }).parse(req.body);
  if (uid === req.user!.id) throw bad('নিজের অ্যাকাউন্ট বন্ধ করা যাবে না');
  const r = await exec('UPDATE users SET is_active = ?, token_version = token_version + 1 WHERE id = ?', [b.isActive ? 1 : 0, uid]);
  if (!r.affectedRows) throw notFound();
  res.json({ ok: true });
}));
export default router;
