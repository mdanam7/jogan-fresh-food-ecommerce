import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { exec, one, query, tx } from '../db';
import { authenticate, setAuthCookie } from '../middleware/auth';
import { asyncHandler, bad, notFound } from '../utils/errors';
import { id, password, phone } from '../utils/validators';

const router = Router();
router.use(authenticate);

router.patch('/profile', asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().trim().min(2).max(80), phone }).parse(req.body);
  await exec('UPDATE users SET name = ?, phone = ? WHERE id = ?', [b.name, b.phone, req.user!.id]);
  res.json({ user: { ...req.user!, ...b } });
}));

router.post('/password', asyncHandler(async (req, res) => {
  const b = z.object({ currentPassword: z.string().min(1).max(72), newPassword: password }).parse(req.body);
  const u = await one<any>('SELECT password_hash, token_version FROM users WHERE id = ?', [req.user!.id]);
  if (!(await bcrypt.compare(b.currentPassword, u.password_hash))) throw bad('বর্তমান পাসওয়ার্ড সঠিক নয়');
  const hash = await bcrypt.hash(b.newPassword, 12);
  await exec('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [hash, req.user!.id]);
  setAuthCookie(res, req.user!.id, u.token_version + 1);   // keep this device signed in, kill all others
  res.json({ ok: true });
}));

const addrSchema = z.object({
  label: z.string().trim().min(1).max(40).default('বাসা'),
  recipientName: z.string().trim().min(2).max(100),
  phone,
  addressLine: z.string().trim().min(5).max(255),
  area: z.string().trim().min(2).max(80),
  zoneId: z.coerce.number().int().positive().nullable().optional(),
  isDefault: z.boolean().default(false),
});

router.get('/addresses', asyncHandler(async (req, res) => {
  res.json({ addresses: await query('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC', [req.user!.id]) });
}));
router.post('/addresses', asyncHandler(async (req, res) => {
  const b = addrSchema.parse(req.body);
  const newId = await tx(async (c) => {
    if (b.isDefault) await exec('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [req.user!.id], c);
    const r = await exec('INSERT INTO addresses(user_id,label,recipient_name,phone,address_line,area,zone_id,is_default) VALUES(?,?,?,?,?,?,?,?)',
      [req.user!.id, b.label, b.recipientName, b.phone, b.addressLine, b.area, b.zoneId ?? null, b.isDefault ? 1 : 0], c);
    return r.insertId;
  });
  res.status(201).json({ id: newId });
}));
router.put('/addresses/:id', asyncHandler(async (req, res) => {
  const aid = id.parse(req.params.id); const b = addrSchema.parse(req.body);
  await tx(async (c) => {
    if (b.isDefault) await exec('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [req.user!.id], c);
    const r = await exec('UPDATE addresses SET label=?,recipient_name=?,phone=?,address_line=?,area=?,zone_id=?,is_default=? WHERE id=? AND user_id=?',
      [b.label, b.recipientName, b.phone, b.addressLine, b.area, b.zoneId ?? null, b.isDefault ? 1 : 0, aid, req.user!.id], c);
    if (!r.affectedRows) throw notFound('ঠিকানা পাওয়া যায়নি');
  });
  res.json({ ok: true });
}));
router.delete('/addresses/:id', asyncHandler(async (req, res) => {
  const r = await exec('DELETE FROM addresses WHERE id = ? AND user_id = ?', [id.parse(req.params.id), req.user!.id]);
  if (!r.affectedRows) throw notFound('ঠিকানা পাওয়া যায়নি');
  res.json({ ok: true });
}));

router.get('/notifications', asyncHandler(async (req, res) => {
  const items = await query('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30', [req.user!.id]);
  const unread = (await one<any>('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND is_read = 0', [req.user!.id]))!.n;
  res.json({ items, unread });
}));
router.post('/notifications/read', asyncHandler(async (req, res) => {
  await exec('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user!.id]);
  res.json({ ok: true });
}));

export default router;
