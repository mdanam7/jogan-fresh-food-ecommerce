import { Router } from 'express';
import { z } from 'zod';
import { exec, one, query } from '../db';
import { authenticate } from '../middleware/auth';
import { asyncHandler, bad, notFound } from '../utils/errors';
import { id } from '../utils/validators';
import { deliveryFeeFor, round2, validQuantity } from '../services/pricing';

const router = Router();
router.use(authenticate);

async function cartId(userId: number) {
  await exec('INSERT IGNORE INTO carts(user_id) VALUES(?)', [userId]);
  return (await one<any>('SELECT id FROM carts WHERE user_id = ?', [userId]))!.id as number;
}

export async function loadCart(userId: number, zoneId?: number) {
  const cid = await cartId(userId);
  const rows = await query<any>(`
    SELECT ci.id, ci.product_id, ci.variant_id, ci.quantity, p.name_bn, p.price, p.price_unit, p.status, i.quantity AS stock,
           v.name_bn AS variant_name, IFNULL(v.extra_fee, 0) AS extra_fee,
           (SELECT url FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC, sort_order, id LIMIT 1) AS image
    FROM cart_items ci JOIN products p ON p.id = ci.product_id JOIN inventory i ON i.product_id = p.id
    LEFT JOIN product_variants v ON v.id = ci.variant_id WHERE ci.cart_id = ? ORDER BY ci.id`, [cid]);
  const issues: string[] = [];
  const items = rows.map((r) => {
    const unitPrice = round2(r.price + r.extra_fee);
    const available = r.status === 'active' && r.stock >= r.quantity;
    if (r.status !== 'active') issues.push(`${r.name_bn} এখন পাওয়া যাচ্ছে না`);
    else if (r.stock < r.quantity) issues.push(`${r.name_bn}: মাত্র ${r.stock} ${r.price_unit} স্টকে আছে`);
    return { id: r.id, productId: r.product_id, variantId: r.variant_id, name: r.name_bn, image: r.image, unit: r.price_unit, variantName: r.variant_name,
      unitPrice, quantity: r.quantity, lineTotal: round2(unitPrice * r.quantity), stock: r.stock, available };
  });
  const subtotal = round2(items.reduce((s, i) => s + i.lineTotal, 0));
  let deliveryFee = 0; let zone = null;
  if (zoneId) {
    zone = await one<any>('SELECT id, name, fee, free_over, est_hours FROM delivery_zones WHERE id = ? AND is_active = 1', [zoneId]);
    if (zone) deliveryFee = items.length ? deliveryFeeFor(zone, subtotal) : 0;
  }
  return { items, subtotal, deliveryFee, total: round2(subtotal + deliveryFee), zone, issues, count: items.length };
}

router.get('/', asyncHandler(async (req, res) => {
  const zoneId = req.query.zoneId ? id.parse(req.query.zoneId) : undefined;
  res.json(await loadCart(req.user!.id, zoneId));
}));

router.post('/items', asyncHandler(async (req, res) => {
  const b = z.object({ productId: id, variantId: id.nullish(), quantity: z.coerce.number().default(1) }).parse(req.body);
  const p = await one<any>("SELECT id, price_unit, status FROM products WHERE id = ?", [b.productId]);
  if (!p || p.status !== 'active') throw bad('পণ্যটি এখন পাওয়া যাচ্ছে না');
  if (!validQuantity(p.price_unit, b.quantity)) throw bad(p.price_unit === 'piece' ? 'পরিমাণ পূর্ণসংখ্যা হতে হবে' : 'পরিমাণ ০.৫ এর গুণিতক হতে হবে (সর্বোচ্চ ১০০)');
  if (b.variantId && !(await one('SELECT 1 FROM product_variants WHERE id = ? AND product_id = ? AND is_active = 1', [b.variantId, p.id]))) throw bad('প্রসেসিং অপশনটি সঠিক নয়');
  const cid = await cartId(req.user!.id);
  await exec(`INSERT INTO cart_items(cart_id,product_id,variant_id,quantity) VALUES(?,?,?,?)
    ON DUPLICATE KEY UPDATE quantity = LEAST(quantity + VALUES(quantity), 100)`, [cid, p.id, b.variantId ?? null, b.quantity]);
  res.status(201).json(await loadCart(req.user!.id));
}));

router.patch('/items/:id', asyncHandler(async (req, res) => {
  const b = z.object({ quantity: z.coerce.number() }).parse(req.body);
  const it = await one<any>(`SELECT ci.id, p.price_unit FROM cart_items ci JOIN carts c ON c.id = ci.cart_id JOIN products p ON p.id = ci.product_id WHERE ci.id = ? AND c.user_id = ?`, [id.parse(req.params.id), req.user!.id]);
  if (!it) throw notFound();
  if (!validQuantity(it.price_unit, b.quantity)) throw bad('পরিমাণ সঠিক নয়');
  await exec('UPDATE cart_items SET quantity = ? WHERE id = ?', [b.quantity, it.id]);
  res.json(await loadCart(req.user!.id));
}));

router.patch('/items/:id/variant', asyncHandler(async (req, res) => {
  const b = z.object({ variantId: id.nullable() }).parse(req.body);
  const it = await one<any>(`SELECT ci.id, ci.cart_id, ci.product_id, ci.quantity FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE ci.id = ? AND c.user_id = ?`, [id.parse(req.params.id), req.user!.id]);
  if (!it) throw notFound();
  if (b.variantId && !(await one('SELECT 1 FROM product_variants WHERE id = ? AND product_id = ? AND is_active = 1', [b.variantId, it.product_id]))) throw bad('প্রসেসিং অপশনটি সঠিক নয়');
  const dup = await one<any>('SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ? AND variant_key = ? AND id <> ?', [it.cart_id, it.product_id, b.variantId ?? 0, it.id]);
  if (dup) { await exec('UPDATE cart_items SET quantity = LEAST(quantity + ?, 100) WHERE id = ?', [it.quantity, dup.id]); await exec('DELETE FROM cart_items WHERE id = ?', [it.id]); }
  else await exec('UPDATE cart_items SET variant_id = ? WHERE id = ?', [b.variantId, it.id]);
  res.json(await loadCart(req.user!.id));
}));

router.delete('/items/:id', asyncHandler(async (req, res) => {
  await exec('DELETE ci FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE ci.id = ? AND c.user_id = ?', [id.parse(req.params.id), req.user!.id]);
  res.json(await loadCart(req.user!.id));
}));
router.delete('/', asyncHandler(async (req, res) => {
  await exec('DELETE ci FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.user_id = ?', [req.user!.id]);
  res.json(await loadCart(req.user!.id));
}));

export default router;
