import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { exec, one, query, tx } from '../db';
import { authenticate, AuthUser, requireRole } from '../middleware/auth';
import { asyncHandler, bad, conflict, forbidden, HttpError, notFound } from '../utils/errors';
import { id, limit, page, phone, email } from '../utils/validators';
import { CUSTOMER_CANCELLABLE, deliveryFeeFor, NEXT_STATUS, round2 } from '../services/pricing';
import { resolveCoupon } from '../services/coupons';
import { addHistory, cancelInTx, changeStatus } from '../services/orders';
import { createPaymentSession } from '../services/payments';
import { notify } from '../services/notify';

const router = Router();
router.use(authenticate);

const checkoutSchema = z.object({
  idempotencyKey: z.string().uuid(),
  recipientName: z.string().trim().min(2).max(100), phone, email,
  addressLine: z.string().trim().min(5).max(255), area: z.string().trim().min(2).max(80),
  zoneId: id, notes: z.string().trim().max(500).optional(),
  paymentMethod: z.enum(['cod', 'bkash', 'nagad', 'card']),
  couponCode: z.string().trim().max(30).optional().or(z.literal('')),
  saveAddress: z.boolean().optional(),
});

/** Checkout: every price is recomputed on the server from the database; client totals are never trusted. */
router.post('/checkout', asyncHandler(async (req, res) => {
  if (req.user!.role !== 'customer') throw forbidden('শুধু গ্রাহক অর্ডার করতে পারেন');
  const b = checkoutSchema.parse(req.body); const uid = req.user!.id;

  const existing = await one<any>('SELECT id FROM orders WHERE user_id = ? AND idempotency_key = ?', [uid, b.idempotencyKey]);
  if (existing) return res.json(await checkoutResponse(existing.id, uid));    // duplicate submit → same order

  const orderId = await tx(async (c) => {
    const zone = await one<any>('SELECT * FROM delivery_zones WHERE id = ? AND is_active = 1', [b.zoneId], c);
    if (!zone) throw bad('ডেলিভারি এলাকা সঠিক নয়');
    // lock product + inventory rows in a stable order to avoid deadlocks and overselling
    const lines = await query<any>(`
      SELECT ci.id AS ci_id, ci.product_id, ci.quantity, p.name_bn, p.price, p.price_unit, p.status, i.quantity AS stock,
             v.name_bn AS variant_name, IFNULL(v.extra_fee,0) AS extra_fee
      FROM cart_items ci JOIN carts ct ON ct.id = ci.cart_id JOIN products p ON p.id = ci.product_id JOIN inventory i ON i.product_id = p.id
      LEFT JOIN product_variants v ON v.id = ci.variant_id WHERE ct.user_id = ? ORDER BY p.id FOR UPDATE`, [uid], c);
    if (!lines.length) throw bad('আপনার কার্ট খালি');
    for (const l of lines) {
      if (l.status !== 'active') throw conflict(`${l.name_bn} এখন পাওয়া যাচ্ছে না, কার্ট থেকে সরিয়ে দিন`);
    }
    const perProduct = new Map<number, number>();
    for (const l of lines) perProduct.set(l.product_id, (perProduct.get(l.product_id) ?? 0) + l.quantity);
    for (const l of lines) if (perProduct.get(l.product_id)! > l.stock) throw conflict(`${l.name_bn}: মাত্র ${l.stock} ${l.price_unit} স্টকে আছে`);

    const priced = lines.map((l) => ({ ...l, unitPrice: round2(l.price + l.extra_fee), lineTotal: round2((l.price + l.extra_fee) * l.quantity) }));
    const subtotal = round2(priced.reduce((s, l) => s + l.lineTotal, 0));
    const deliveryFee = deliveryFeeFor(zone, subtotal);
    let discount = 0; let couponId: number | null = null;
    if (b.couponCode) { const cp = await resolveCoupon(b.couponCode, subtotal, c, true); discount = cp.discount; couponId = cp.id; }
    const total = round2(subtotal + deliveryFee - discount);

    const online = b.paymentMethod !== 'cod';
    let oid = 0;
    for (let attempt = 0; attempt < 5 && !oid; attempt++) {
      const d = new Date(); const num = `JG${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}-${crypto.randomInt(10000, 99999)}`;
      try {
        oid = (await exec(`INSERT INTO orders(order_number,user_id,status,subtotal,delivery_fee,discount,total,coupon_id,payment_method,payment_status,recipient_name,phone,email,address_line,area,zone_id,notes,idempotency_key)
          VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,?,?,?,?)`,
          [num, uid, online ? 'pending_payment' : 'placed', subtotal, deliveryFee, discount, total, couponId, b.paymentMethod, b.recipientName, b.phone, b.email, b.addressLine, b.area, zone.id, b.notes ?? null, b.idempotencyKey], c)).insertId;
      } catch (e: any) { if (e.code !== 'ER_DUP_ENTRY' || /uq_order_idem/.test(e.message)) throw e; }
    }
    if (!oid) throw new HttpError(500, 'অর্ডার নম্বর তৈরি করা যায়নি');
    for (const l of priced) {
      await exec('INSERT INTO order_items(order_id,product_id,name_snapshot,unit,variant_name,unit_price,quantity,line_total) VALUES(?,?,?,?,?,?,?,?)',
        [oid, l.product_id, l.name_bn, l.price_unit, l.variant_name, l.unitPrice, l.quantity, l.lineTotal], c);
    }
    for (const [pid, qty] of perProduct) {                    // atomic guard: never goes below zero
      const r = await exec('UPDATE inventory SET quantity = quantity - ? WHERE product_id = ? AND quantity >= ?', [qty, pid, qty], c);
      if (!r.affectedRows) throw conflict('দুঃখিত, অন্য একজন ক্রেতা এইমাত্র স্টক শেষ করে ফেলেছেন। কার্ট আপডেট করুন');
    }
    if (couponId) await exec('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [couponId], c);
    await exec('INSERT INTO payments(order_id,method,provider,amount,provider_ref) VALUES(?,?,?,?,?)', [oid, b.paymentMethod, online ? 'sandbox' : 'cash', total, crypto.randomBytes(16).toString('hex')], c);
    await exec('INSERT INTO deliveries(order_id,estimated_at) VALUES(?, UTC_TIMESTAMP() + INTERVAL ? HOUR)', [oid, zone.est_hours], c);
    await addHistory(c, oid, online ? 'pending_payment' : 'placed', uid, online ? 'পেমেন্টের অপেক্ষায়' : 'ক্যাশ অন ডেলিভারি');
    await exec('DELETE ci FROM cart_items ci JOIN carts ct ON ct.id = ci.cart_id WHERE ct.user_id = ?', [uid], c);
    if (b.saveAddress && !(await one('SELECT 1 FROM addresses WHERE user_id = ? AND address_line = ?', [uid, b.addressLine], c)))
      await exec('INSERT INTO addresses(user_id,label,recipient_name,phone,address_line,area,zone_id) VALUES(?,?,?,?,?,?,?)', [uid, 'বাসা', b.recipientName, b.phone, b.addressLine, b.area, zone.id], c);
    return oid;
  });

  const o = (await one<any>('SELECT order_number, payment_method FROM orders WHERE id = ?', [orderId]))!;
  if (o.payment_method === 'cod') {
    await notify(uid, 'order', `অর্ডার ${o.order_number} গৃহীত হয়েছে`, 'ক্যাশ অন ডেলিভারি', `/orders/${orderId}`);
    const staffIds = await query<any>("SELECT id FROM users WHERE role='admin' AND is_active=1 UNION SELECT DISTINCT p.seller_id FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=? AND p.seller_id IS NOT NULL", [orderId]);
    for (const s of staffIds) await notify(s.id, 'order', `নতুন অর্ডার ${o.order_number}`, undefined, '/manage/orders');
  }
  res.status(201).json(await checkoutResponse(orderId, uid));
}));

async function checkoutResponse(orderId: number, uid: number) {
  const order = (await one<any>('SELECT id, order_number, status, total, payment_method, payment_status FROM orders WHERE id = ?', [orderId]))!;
  const pay = order.payment_method !== 'cod' && order.status === 'pending_payment' ? await createPaymentSession(orderId, uid) : null;
  return { order, payment: pay };
}

router.get('/', asyncHandler(async (req, res) => {
  const pg = page.parse(req.query.page); const lim = limit(30, 10).parse(req.query.limit);
  const total = (await one<any>('SELECT COUNT(*) n FROM orders WHERE user_id = ?', [req.user!.id]))!.n;
  const items = await query(`SELECT o.id, o.order_number, o.status, o.total, o.payment_method, o.payment_status, o.created_at,
    (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS item_count,
    (SELECT GROUP_CONCAT(name_snapshot SEPARATOR '، ') FROM order_items WHERE order_id = o.id) AS names
    FROM orders o WHERE o.user_id = ? ORDER BY o.id DESC LIMIT ? OFFSET ?`, [req.user!.id, lim, (pg - 1) * lim]);
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / lim)) });
}));

async function sellerHasItem(u: AuthUser, orderId: number) {
  return !!(await one('SELECT 1 FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ? AND p.seller_id = ? LIMIT 1', [orderId, u.id]));
}
async function accessibleOrder(u: AuthUser, orderId: number) {
  const o = await one<any>('SELECT o.*, z.name AS zone_name FROM orders o LEFT JOIN delivery_zones z ON z.id = o.zone_id WHERE o.id = ?', [orderId]);
  if (!o) throw notFound('অর্ডার পাওয়া যায়নি');
  const owner = o.user_id === u.id;
  if (!owner && u.role === 'customer') throw notFound('অর্ডার পাওয়া যায়নি');         // don't reveal existence
  if (u.role === 'seller' && !(await sellerHasItem(u, orderId))) throw notFound('অর্ডার পাওয়া যায়নি');
  return { o, masked: u.role === 'seller' && !owner };
}

async function orderDetail(u: AuthUser, orderId: number) {
  const { o, masked } = await accessibleOrder(u, orderId);
  const items = await query(`SELECT oi.*, (SELECT url FROM product_images WHERE product_id = oi.product_id ORDER BY is_primary DESC, id LIMIT 1) AS image,
    (SELECT id FROM reviews WHERE order_item_id = oi.id) AS review_id FROM order_items oi WHERE oi.order_id = ?`, [orderId]);
  const history = await query('SELECT status, note, created_at FROM order_status_history WHERE order_id = ? ORDER BY id', [orderId]);
  const payment = await one<any>('SELECT id, method, provider, amount, status, transaction_id, verified_at, created_at FROM payments WHERE order_id = ?', [orderId]);
  const delivery = await one<any>('SELECT status, estimated_at, delivered_at FROM deliveries WHERE order_id = ?', [orderId]);
  if (masked) { o.phone = null; o.email = null; o.address_line = null; }          // sellers never see private contact details
  delete o.idempotency_key;
  return { order: o, items, history, payment, delivery, nextStatuses: u.role === 'customer' ? [] : NEXT_STATUS[o.status as keyof typeof NEXT_STATUS] };
}

router.get('/:id', asyncHandler(async (req, res) => { res.json(await orderDetail(req.user!, id.parse(req.params.id))); }));

router.get('/:id/invoice', asyncHandler(async (req, res) => {
  const d = await orderDetail(req.user!, id.parse(req.params.id));
  res.json({ ...d, company: { name: 'জোগান (JOGAN)', tagline: 'সতেজতার নিশ্চয়তা, মানের সাথে আপোষ নয়।', address: 'ঢাকা, বাংলাদেশ', phone: '+880 1700-000000' } });
}));

router.post('/:id/cancel', asyncHandler(async (req, res) => {
  const oid = id.parse(req.params.id);
  const { reason } = z.object({ reason: z.string().trim().max(200).optional() }).parse(req.body ?? {});
  await tx(async (c) => {
    const o = await one<any>('SELECT user_id, status FROM orders WHERE id = ? FOR UPDATE', [oid], c);
    if (!o || o.user_id !== req.user!.id) throw notFound('অর্ডার পাওয়া যায়নি');
    if (!CUSTOMER_CANCELLABLE.includes(o.status)) throw conflict('অর্ডার নিশ্চিত হওয়ার পর প্রসেসিং শুরু হলে গ্রাহক বাতিল করতে পারেন না। মেসেজে সহায়তা নিন');
    await cancelInTx(c, oid, req.user!.id, reason || 'গ্রাহক কর্তৃক বাতিল');
  });
  res.json({ ok: true });
}));

/* ---------- staff: list + status updates ---------- */
export const manageRouter = Router();
manageRouter.use(authenticate, requireRole('seller', 'admin'));

manageRouter.get('/', asyncHandler(async (req, res) => {
  const u = req.user!; const f = z.object({ status: z.string().optional(), page, limit: limit(50, 15) }).parse(req.query);
  const where: string[] = []; const params: any[] = [];
  if (u.role === 'seller') { where.push('EXISTS (SELECT 1 FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = o.id AND p.seller_id = ?)'); params.push(u.id); }
  if (f.status) { where.push('o.status = ?'); params.push(f.status); }
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = (await one<any>(`SELECT COUNT(*) n FROM orders o ${W}`, params))!.n;
  const items = await query(`SELECT o.id, o.order_number, o.status, o.total, o.payment_method, o.payment_status, o.created_at, o.area,
    ${u.role === 'seller' ? "NULL" : 'o.recipient_name'} AS recipient_name, (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS item_count
    FROM orders o ${W} ORDER BY o.id DESC LIMIT ? OFFSET ?`, [...params, f.limit, (f.page - 1) * f.limit]);
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / f.limit)) });
}));

manageRouter.patch('/:id/status', asyncHandler(async (req, res) => {
  const oid = id.parse(req.params.id);
  const b = z.object({ status: z.enum(['confirmed', 'processing', 'preparing', 'out_for_delivery', 'delivered', 'cancelled']), note: z.string().trim().max(200).optional() }).parse(req.body);
  if (req.user!.role === 'seller' && !(await sellerHasItem(req.user!, oid))) throw notFound('অর্ডার পাওয়া যায়নি');
  await changeStatus(oid, b.status, req.user!.id, b.note);
  res.json(await orderDetail(req.user!, oid));
}));

export default router;
