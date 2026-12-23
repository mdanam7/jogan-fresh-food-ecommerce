import { Router } from 'express';
import { z } from 'zod';
import { exec, one, query } from '../db';
import { authenticate, requireRole } from '../middleware/auth';
import { asyncHandler, notFound } from '../utils/errors';
import { id } from '../utils/validators';

const router = Router();

router.get('/categories', asyncHandler(async (req, res) => {
  const all = req.query.all === '1';
  const cats = await query<any>(`SELECT * FROM categories ${all ? '' : 'WHERE is_active = 1'} ORDER BY sort_order, id`);
  const subs = await query<any>(`SELECT * FROM subcategories ${all ? '' : 'WHERE is_active = 1'} ORDER BY sort_order, id`);
  res.json({ categories: cats.map((c) => ({ ...c, subcategories: subs.filter((s) => s.category_id === c.id) })) });
}));

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,80}$/, 'slug শুধু ইংরেজি ছোট হাতের অক্ষর, সংখ্যা ও হাইফেন হতে পারে');
const catSchema = z.object({
  nameBn: z.string().trim().min(2).max(80), nameEn: z.string().trim().max(80).nullish(), slug,
  sortOrder: z.coerce.number().int().default(0), isActive: z.boolean().default(true),
});
const admin = [authenticate, requireRole('admin')];

router.post('/categories', ...admin, asyncHandler(async (req, res) => {
  const b = catSchema.parse(req.body);
  const r = await exec('INSERT INTO categories(name_bn,name_en,slug,sort_order,is_active) VALUES(?,?,?,?,?)', [b.nameBn, b.nameEn ?? null, b.slug, b.sortOrder, b.isActive ? 1 : 0]);
  res.status(201).json({ id: r.insertId });
}));
router.put('/categories/:id', ...admin, asyncHandler(async (req, res) => {
  const b = catSchema.parse(req.body);
  const r = await exec('UPDATE categories SET name_bn=?,name_en=?,slug=?,sort_order=?,is_active=? WHERE id=?', [b.nameBn, b.nameEn ?? null, b.slug, b.sortOrder, b.isActive ? 1 : 0, id.parse(req.params.id)]);
  if (!r.affectedRows) throw notFound();
  res.json({ ok: true });
}));
router.delete('/categories/:id', ...admin, asyncHandler(async (req, res) => {
  await exec('DELETE FROM categories WHERE id = ?', [id.parse(req.params.id)]);   // FK RESTRICT → 409 if in use
  res.json({ ok: true });
}));

const subSchema = catSchema.extend({ categoryId: id });
router.post('/subcategories', ...admin, asyncHandler(async (req, res) => {
  const b = subSchema.parse(req.body);
  const r = await exec('INSERT INTO subcategories(category_id,name_bn,name_en,slug,sort_order,is_active) VALUES(?,?,?,?,?,?)', [b.categoryId, b.nameBn, b.nameEn ?? null, b.slug, b.sortOrder, b.isActive ? 1 : 0]);
  res.status(201).json({ id: r.insertId });
}));
router.put('/subcategories/:id', ...admin, asyncHandler(async (req, res) => {
  const b = subSchema.parse(req.body);
  const sid = id.parse(req.params.id);
  const r = await exec('UPDATE subcategories SET category_id=?,name_bn=?,name_en=?,slug=?,sort_order=?,is_active=? WHERE id=?', [b.categoryId, b.nameBn, b.nameEn ?? null, b.slug, b.sortOrder, b.isActive ? 1 : 0, sid]);
  if (!r.affectedRows) throw notFound();
  await exec('UPDATE products SET category_id = ? WHERE subcategory_id = ?', [b.categoryId, sid]);
  res.json({ ok: true });
}));
router.delete('/subcategories/:id', ...admin, asyncHandler(async (req, res) => {
  await exec('DELETE FROM subcategories WHERE id = ?', [id.parse(req.params.id)]);
  res.json({ ok: true });
}));

/* delivery zones — public read, admin write */
router.get('/delivery/zones', asyncHandler(async (req, res) => {
  res.json({ zones: await query(`SELECT * FROM delivery_zones ${req.query.all === '1' ? '' : 'WHERE is_active = 1'} ORDER BY fee, id`) });
}));
const zoneSchema = z.object({ name: z.string().trim().min(2).max(100), fee: z.coerce.number().min(0).max(5000), freeOver: z.coerce.number().min(0).nullish(),
  estHours: z.coerce.number().int().min(1).max(72).default(4), isActive: z.boolean().default(true) });
router.post('/delivery/zones', ...admin, asyncHandler(async (req, res) => {
  const b = zoneSchema.parse(req.body);
  const r = await exec('INSERT INTO delivery_zones(name,fee,free_over,est_hours,is_active) VALUES(?,?,?,?,?)', [b.name, b.fee, b.freeOver ?? null, b.estHours, b.isActive ? 1 : 0]);
  res.status(201).json({ id: r.insertId });
}));
router.put('/delivery/zones/:id', ...admin, asyncHandler(async (req, res) => {
  const b = zoneSchema.parse(req.body);
  const r = await exec('UPDATE delivery_zones SET name=?,fee=?,free_over=?,est_hours=?,is_active=? WHERE id=?', [b.name, b.fee, b.freeOver ?? null, b.estHours, b.isActive ? 1 : 0, id.parse(req.params.id)]);
  if (!r.affectedRows) throw notFound();
  res.json({ ok: true });
}));

router.post('/coupons/validate', authenticate, asyncHandler(async (req, res) => {
  const { resolveCoupon } = await import('../services/coupons');
  const b = z.object({ code: z.string().trim().min(2).max(30), subtotal: z.coerce.number().min(0) }).parse(req.body);
  res.json(await resolveCoupon(b.code, b.subtotal));
}));

export default router;
