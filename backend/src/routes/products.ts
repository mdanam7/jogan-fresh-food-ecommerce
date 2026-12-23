import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { z } from 'zod';
import { env } from '../config/env';
import { exec, one, query, tx } from '../db';
import { authenticate, AuthUser, requireRole } from '../middleware/auth';
import { asyncHandler, bad, forbidden, notFound } from '../utils/errors';
import { id, limit, page } from '../utils/validators';

const router = Router();
const likeEsc = (s: string) => s.replace(/[\\%_]/g, (m) => '\\' + m);

const listSchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),               // category slug
  subcategory: z.coerce.number().int().positive().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  availability: z.enum(['all', 'in_stock']).default('all'),
  origin: z.string().trim().max(80).optional(),
  type: z.string().trim().max(60).optional(),
  sort: z.enum(['popular', 'price_asc', 'price_desc', 'rating', 'newest']).default('popular'),
  page, limit: limit(),
});

const card = (extra = '') => `
  SELECT p.id, p.sku, p.name_bn, p.name_en, p.price, p.price_unit, p.origin, p.product_type, p.status, p.avg_rating, p.review_count, p.sold_count,
         p.category_id, p.subcategory_id, c.slug AS category_slug, c.name_bn AS category_name, s.name_bn AS subcategory_name,
         i.quantity AS stock, (p.status = 'active' AND i.quantity > 0) AS available,
         (SELECT url FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC, sort_order, id LIMIT 1) AS image${extra}
  FROM products p JOIN categories c ON c.id = p.category_id JOIN subcategories s ON s.id = p.subcategory_id
  JOIN inventory i ON i.product_id = p.id`;

const ORDER_BY: Record<string, string> = {
  popular: 'p.sold_count DESC, p.avg_rating DESC, p.id DESC', price_asc: 'p.price ASC, p.id', price_desc: 'p.price DESC, p.id',
  rating: 'p.avg_rating DESC, p.review_count DESC, p.id', newest: 'p.created_at DESC, p.id DESC',
};

router.get('/', asyncHandler(async (req, res) => {
  const f = listSchema.parse(req.query);
  const where: string[] = ["p.status IN ('active','unavailable')"]; const params: any[] = [];
  if (f.q) {
    const like = `%${likeEsc(f.q)}%`;
    where.push('(p.name_bn LIKE ? OR p.name_en LIKE ? OR p.description LIKE ? OR s.name_bn LIKE ?)');
    params.push(like, like, like, like);
  }
  if (f.category) { where.push('c.slug = ?'); params.push(f.category); }
  if (f.subcategory) { where.push('p.subcategory_id = ?'); params.push(f.subcategory); }
  if (f.minPrice != null) { where.push('p.price >= ?'); params.push(f.minPrice); }
  if (f.maxPrice != null) { where.push('p.price <= ?'); params.push(f.maxPrice); }
  if (f.minRating) { where.push('p.avg_rating >= ?'); params.push(f.minRating); }
  if (f.availability === 'in_stock') where.push("p.status = 'active' AND i.quantity > 0");
  if (f.origin) { where.push('p.origin = ?'); params.push(f.origin); }
  if (f.type) { where.push('p.product_type = ?'); params.push(f.type); }
  const W = 'WHERE ' + where.join(' AND ');
  const total = (await one<any>(`SELECT COUNT(*) n FROM products p JOIN categories c ON c.id=p.category_id JOIN subcategories s ON s.id=p.subcategory_id JOIN inventory i ON i.product_id=p.id ${W}`, params))!.n;
  const items = await query(`${card()} ${W} ORDER BY ${ORDER_BY[f.sort]} LIMIT ? OFFSET ?`, [...params, f.limit, (f.page - 1) * f.limit]);
  res.json({ items, total, page: f.page, pages: Math.max(1, Math.ceil(total / f.limit)) });
}));

router.get('/suggest', asyncHandler(async (req, res) => {
  const q = z.string().trim().min(1).max(60).parse(req.query.q);
  const like = `%${likeEsc(q)}%`;
  const items = await query(`SELECT id, name_bn, name_en FROM products WHERE status IN ('active','unavailable') AND (name_bn LIKE ? OR name_en LIKE ?)
    ORDER BY (name_bn LIKE ? OR name_en LIKE ?) DESC, sold_count DESC LIMIT 8`, [like, like, `${likeEsc(q)}%`, `${likeEsc(q)}%`]);
  res.json({ items });
}));

router.get('/filters', asyncHandler(async (_req, res) => {
  const origins = await query<any>("SELECT DISTINCT origin FROM products WHERE origin IS NOT NULL AND status <> 'archived' ORDER BY origin");
  const types = await query<any>("SELECT DISTINCT product_type FROM products WHERE product_type IS NOT NULL AND status <> 'archived' ORDER BY product_type");
  res.json({ origins: origins.map((o) => o.origin), types: types.map((t) => t.product_type) });
}));

/* ---------- management (seller: own products, admin: all) — declared before /:id ---------- */
const staff = [authenticate, requireRole('seller', 'admin')];
const canManage = (u: AuthUser, p: { seller_id: number | null }) => u.role === 'admin' || p.seller_id === u.id;
async function ownedProduct(u: AuthUser, pid: number) {
  const p = await one<any>('SELECT * FROM products WHERE id = ?', [pid]);
  if (!p) throw notFound('পণ্য পাওয়া যায়নি');
  if (!canManage(u, p)) throw forbidden('এটি আপনার পণ্য নয়');
  return p;
}

router.get('/manage/list', ...staff, asyncHandler(async (req, res) => {
  const u = req.user!; const f = z.object({ q: z.string().trim().max(80).optional(), status: z.enum(['active', 'unavailable', 'archived']).optional(), page, limit: limit(100, 20) }).parse(req.query);
  const where: string[] = []; const params: any[] = [];
  if (u.role === 'seller') { where.push('p.seller_id = ?'); params.push(u.id); }
  if (f.q) { where.push('(p.name_bn LIKE ? OR p.name_en LIKE ? OR p.sku LIKE ?)'); const l = `%${likeEsc(f.q)}%`; params.push(l, l, l); }
  if (f.status) { where.push('p.status = ?'); params.push(f.status); } else where.push("p.status <> 'archived'");
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = (await one<any>(`SELECT COUNT(*) n FROM products p ${W}`, params))!.n;
  const items = await query(`${card(', i.low_stock_threshold, (i.quantity <= i.low_stock_threshold) AS low_stock')} ${W} ORDER BY p.id DESC LIMIT ? OFFSET ?`, [...params, f.limit, (f.page - 1) * f.limit]);
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / f.limit)) });
}));

router.get('/manage/low-stock', ...staff, asyncHandler(async (req, res) => {
  const u = req.user!;
  const items = await query(`SELECT p.id, p.sku, p.name_bn, p.price_unit, i.quantity, i.low_stock_threshold FROM products p JOIN inventory i ON i.product_id = p.id
    WHERE p.status <> 'archived' AND i.quantity <= i.low_stock_threshold ${u.role === 'seller' ? 'AND p.seller_id = ?' : ''} ORDER BY i.quantity`, u.role === 'seller' ? [u.id] : []);
  res.json({ items });
}));

const productSchema = z.object({
  nameBn: z.string().trim().min(2).max(120), nameEn: z.string().trim().max(120).nullish(),
  subcategoryId: id, description: z.string().trim().max(3000).nullish(),
  price: z.coerce.number().min(1).max(1000000), priceUnit: z.enum(['kg', 'piece', 'dozen']).default('kg'),
  origin: z.string().trim().max(80).nullish(), weightInfo: z.string().trim().max(120).nullish(), productType: z.string().trim().max(60).nullish(),
  status: z.enum(['active', 'unavailable']).default('active'),
  stock: z.coerce.number().min(0).max(1000000).default(0), lowStockThreshold: z.coerce.number().min(0).default(5),
  sellerId: z.coerce.number().int().positive().nullish(),
  variants: z.array(z.object({ id: z.number().int().positive().optional(), nameBn: z.string().trim().min(1).max(80), extraFee: z.coerce.number().min(0).max(5000).default(0) })).max(8).default([]),
});

async function syncVariants(c: any, pid: number, variants: z.infer<typeof productSchema>['variants']) {
  const keep = variants.filter((v) => v.id).map((v) => v.id!);
  await exec(`UPDATE product_variants SET is_active = 0 WHERE product_id = ? ${keep.length ? 'AND id NOT IN (?)' : ''}`, keep.length ? [pid, keep] : [pid], c);
  for (const v of variants) {
    if (v.id) await exec('UPDATE product_variants SET name_bn=?, extra_fee=?, is_active=1 WHERE id=? AND product_id=?', [v.nameBn, v.extraFee, v.id, pid], c);
    else await exec('INSERT INTO product_variants(product_id,name_bn,extra_fee) VALUES(?,?,?)', [pid, v.nameBn, v.extraFee], c);
  }
}

router.post('/', ...staff, asyncHandler(async (req, res) => {
  const u = req.user!; const b = productSchema.parse(req.body);
  const sub = await one<any>('SELECT id, category_id FROM subcategories WHERE id = ?', [b.subcategoryId]);
  if (!sub) throw bad('সাবক্যাটাগরি সঠিক নয়');
  const sellerId = u.role === 'seller' ? u.id : b.sellerId ?? null;
  const sku = 'JG-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  const pid = await tx(async (c) => {
    const r = await exec(`INSERT INTO products(sku,seller_id,category_id,subcategory_id,name_bn,name_en,description,price,price_unit,origin,weight_info,product_type,status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [sku, sellerId, sub.category_id, sub.id, b.nameBn, b.nameEn ?? null, b.description ?? null, b.price, b.priceUnit, b.origin ?? null, b.weightInfo ?? null, b.productType ?? null, b.status], c);
    await exec('INSERT INTO inventory(product_id,quantity,low_stock_threshold) VALUES(?,?,?)', [r.insertId, b.stock, b.lowStockThreshold], c);
    await syncVariants(c, r.insertId, b.variants.map((v) => ({ ...v, id: undefined })));
    return r.insertId;
  });
  res.status(201).json({ id: pid, sku });
}));

router.put('/:id', ...staff, asyncHandler(async (req, res) => {
  const pid = id.parse(req.params.id); const p = await ownedProduct(req.user!, pid); const b = productSchema.parse(req.body);
  const sub = await one<any>('SELECT id, category_id FROM subcategories WHERE id = ?', [b.subcategoryId]);
  if (!sub) throw bad('সাবক্যাটাগরি সঠিক নয়');
  await tx(async (c) => {
    await exec(`UPDATE products SET category_id=?,subcategory_id=?,name_bn=?,name_en=?,description=?,price=?,price_unit=?,origin=?,weight_info=?,product_type=?,status=?${req.user!.role === 'admin' && b.sellerId !== undefined ? ',seller_id=?' : ''} WHERE id=?`,
      [sub.category_id, sub.id, b.nameBn, b.nameEn ?? null, b.description ?? null, b.price, b.priceUnit, b.origin ?? null, b.weightInfo ?? null, b.productType ?? null, b.status,
        ...(req.user!.role === 'admin' && b.sellerId !== undefined ? [b.sellerId ?? null] : []), p.id], c);
    await exec('UPDATE inventory SET quantity = ?, low_stock_threshold = ? WHERE product_id = ?', [b.stock, b.lowStockThreshold, p.id], c);
    await syncVariants(c, p.id, b.variants);
  });
  res.json({ ok: true });
}));

router.patch('/:id/inventory', ...staff, asyncHandler(async (req, res) => {
  const p = await ownedProduct(req.user!, id.parse(req.params.id));
  const b = z.object({ quantity: z.coerce.number().min(0).max(1000000).optional(), delta: z.coerce.number().min(-1000000).max(1000000).optional(), lowStockThreshold: z.coerce.number().min(0).optional(), status: z.enum(['active', 'unavailable']).optional() }).parse(req.body);
  await tx(async (c) => {
    if (b.quantity !== undefined) await exec('UPDATE inventory SET quantity = ? WHERE product_id = ?', [b.quantity, p.id], c);
    if (b.delta !== undefined) {
      const r = await exec('UPDATE inventory SET quantity = quantity + ? WHERE product_id = ? AND quantity + ? >= 0', [b.delta, p.id, b.delta], c);
      if (!r.affectedRows) throw bad('স্টক ঋণাত্মক হতে পারে না');
    }
    if (b.lowStockThreshold !== undefined) await exec('UPDATE inventory SET low_stock_threshold = ? WHERE product_id = ?', [b.lowStockThreshold, p.id], c);
    if (b.status) await exec('UPDATE products SET status = ? WHERE id = ?', [b.status, p.id], c);
  });
  res.json(await one('SELECT quantity, low_stock_threshold FROM inventory WHERE product_id = ?', [p.id]));
}));

/** Hard-delete only if the product was never ordered; otherwise archive so order history stays intact. */
router.delete('/:id', ...staff, asyncHandler(async (req, res) => {
  const p = await ownedProduct(req.user!, id.parse(req.params.id));
  const used = await one('SELECT 1 FROM order_items WHERE product_id = ? UNION SELECT 1 FROM booking_items WHERE product_id = ? LIMIT 1', [p.id, p.id]);
  if (used) { await exec("UPDATE products SET status = 'archived' WHERE id = ?", [p.id]); return res.json({ archived: true }); }
  await exec('DELETE FROM products WHERE id = ?', [p.id]);
  res.json({ deleted: true });
}));

/* images */
fs.mkdirSync(path.join(env.uploadDir, 'products'), { recursive: true });
const EXT: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const upload = multer({
  storage: multer.diskStorage({ destination: path.join(env.uploadDir, 'products'), filename: (_r, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + EXT[f.mimetype]) }),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: (_r, f, cb) => (EXT[f.mimetype] ? cb(null, true) : cb(bad('শুধু JPG, PNG বা WebP ছবি দেওয়া যাবে'))),
});
router.post('/:id/images', ...staff, upload.single('image'), asyncHandler(async (req, res) => {
  const p = await ownedProduct(req.user!, id.parse(req.params.id));
  if (!req.file) throw bad('ছবি নির্বাচন করুন');
  const url = `/uploads/products/${req.file.filename}`;
  const has = await one('SELECT 1 FROM product_images WHERE product_id = ?', [p.id]);
  const r = await exec('INSERT INTO product_images(product_id,url,is_primary,sort_order) VALUES(?,?,?,?)', [p.id, url, has ? 0 : 1, 0]);
  res.status(201).json({ id: r.insertId, url });
}));
router.delete('/:id/images/:imageId', ...staff, asyncHandler(async (req, res) => {
  const p = await ownedProduct(req.user!, id.parse(req.params.id));
  const img = await one<any>('SELECT * FROM product_images WHERE id = ? AND product_id = ?', [id.parse(req.params.imageId), p.id]);
  if (!img) throw notFound();
  await exec('DELETE FROM product_images WHERE id = ?', [img.id]);
  fs.unlink(path.join(env.uploadDir, 'products', path.basename(img.url)), () => undefined);
  if (img.is_primary) await exec('UPDATE product_images SET is_primary = 1 WHERE product_id = ? ORDER BY id LIMIT 1', [p.id]);
  res.json({ ok: true });
}));

/* ---------- public detail + reviews ---------- */
router.get('/:id', asyncHandler(async (req, res) => {
  const pid = id.parse(req.params.id);
  const p = await one<any>(`${card(', p.description, p.weight_info, i.low_stock_threshold, p.seller_id, (SELECT shop_name FROM seller_profiles WHERE user_id = p.seller_id) AS shop_name')} WHERE p.id = ? AND p.status <> 'archived'`, [pid]);
  if (!p) throw notFound('পণ্য পাওয়া যায়নি');
  const images = await query('SELECT id, url, is_primary FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order, id', [pid]);
  const variants = await query('SELECT id, name_bn, extra_fee FROM product_variants WHERE product_id = ? AND is_active = 1 ORDER BY id', [pid]);
  const breakdown = await query('SELECT rating, COUNT(*) n FROM reviews WHERE product_id = ? AND is_visible = 1 GROUP BY rating', [pid]);
  const related = await query(`${card()} WHERE p.subcategory_id = ? AND p.id <> ? AND p.status = 'active' ORDER BY p.sold_count DESC LIMIT 4`, [p.subcategory_id, pid]);
  res.json({ product: p, images, variants, ratingBreakdown: breakdown, related });
}));

router.get('/:id/reviews', asyncHandler(async (req, res) => {
  const pid = id.parse(req.params.id); const pg = page.parse(req.query.page);
  const items = await query(`SELECT r.id, r.rating, r.comment, r.created_at, u.name AS author FROM reviews r JOIN users u ON u.id = r.user_id
    WHERE r.product_id = ? AND r.is_visible = 1 ORDER BY r.id DESC LIMIT 10 OFFSET ?`, [pid, (pg - 1) * 10]);
  res.json({ items });
}));

/** Order items of this product the customer received and has not reviewed yet. */
router.get('/:id/review-eligibility', authenticate, asyncHandler(async (req, res) => {
  const items = await query(`SELECT oi.id AS order_item_id, o.order_number FROM order_items oi JOIN orders o ON o.id = oi.order_id
    WHERE oi.product_id = ? AND o.user_id = ? AND o.status = 'delivered' AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.order_item_id = oi.id)`, [id.parse(req.params.id), req.user!.id]);
  res.json({ eligible: items.length > 0, items });
}));

router.post('/:id/reviews', authenticate, asyncHandler(async (req, res) => {
  const pid = id.parse(req.params.id);
  const b = z.object({ orderItemId: id, rating: z.coerce.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() }).parse(req.body);
  const oi = await one<any>(`SELECT oi.id FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.id = ? AND oi.product_id = ? AND o.user_id = ? AND o.status = 'delivered'`, [b.orderItemId, pid, req.user!.id]);
  if (!oi) throw forbidden('শুধু ডেলিভারি পাওয়া পণ্যেই রিভিউ দেওয়া যায়');
  await tx(async (c) => {
    await exec('INSERT INTO reviews(product_id,user_id,order_item_id,rating,comment) VALUES(?,?,?,?,?)', [pid, req.user!.id, oi.id, b.rating, b.comment ?? null], c);
    await exec(`UPDATE products SET avg_rating = (SELECT ROUND(AVG(rating),2) FROM reviews WHERE product_id = ? AND is_visible = 1),
      review_count = (SELECT COUNT(*) FROM reviews WHERE product_id = ? AND is_visible = 1) WHERE id = ?`, [pid, pid, pid], c);
  });
  res.status(201).json({ ok: true });
}));

export default router;
