import { PoolConnection } from 'mysql2/promise';
import { exec, one, query, tx } from '../db';
import { notify } from './notify';
import { OrderStatus, canTransition } from './pricing';
import { HttpError } from '../utils/errors';

export const STATUS_BN: Record<string, string> = {
  pending_payment: 'পেমেন্টের অপেক্ষায়', placed: 'অর্ডার গৃহীত', confirmed: 'অর্ডার নিশ্চিত', processing: 'প্রসেসিং চলছে',
  preparing: 'প্রস্তুত করা হচ্ছে', out_for_delivery: 'ডেলিভারির পথে', delivered: 'ডেলিভারি সম্পন্ন', cancelled: 'বাতিল',
};

export async function addHistory(c: PoolConnection, orderId: number, status: string, by: number | null, note?: string) {
  await exec('INSERT INTO order_status_history(order_id,status,note,changed_by) VALUES(?,?,?,?)', [orderId, status, note ?? null, by], c);
}

/** Restock + cancel inside an existing transaction. Idempotent: already-cancelled/delivered orders are rejected. */
export async function cancelInTx(c: PoolConnection, orderId: number, by: number | null, reason: string) {
  const o = await one<any>('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId], c);
  if (!o) throw new HttpError(404, 'অর্ডার পাওয়া যায়নি');
  if (o.status === 'cancelled' || o.status === 'delivered') throw new HttpError(409, 'এই অর্ডার আর বাতিল করা যাবে না');
  const items = await query<any>('SELECT product_id, quantity FROM order_items WHERE order_id = ? ORDER BY product_id', [orderId], c);
  for (const it of items) await exec('UPDATE inventory SET quantity = quantity + ? WHERE product_id = ?', [it.quantity, it.product_id], c);
  const refund = o.payment_status === 'paid' && o.payment_method !== 'cod';
  await exec('UPDATE orders SET status = "cancelled", cancel_reason = ?, payment_status = ? WHERE id = ?', [reason, refund ? 'refund_pending' : o.payment_status === 'paid' ? 'paid' : 'failed', orderId], c);
  if (refund) await exec("UPDATE payments SET status = 'refund_pending' WHERE order_id = ? AND status = 'paid'", [orderId], c);
  else await exec("UPDATE payments SET status = 'failed' WHERE order_id = ? AND status = 'pending'", [orderId], c);
  await exec("UPDATE deliveries SET status = 'failed', notes = ? WHERE order_id = ?", [reason, orderId], c);
  await addHistory(c, orderId, 'cancelled', by, reason);
  return o;
}

/** Staff status progression (admin, or seller owning an item in the order). */
export async function changeStatus(orderId: number, to: OrderStatus, by: number, note?: string) {
  const o = await tx(async (c) => {
    const cur = await one<any>('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId], c);
    if (!cur) throw new HttpError(404, 'অর্ডার পাওয়া যায়নি');
    if (cur.status === 'pending_payment') throw new HttpError(409, 'পেমেন্ট সম্পন্ন না হওয়া পর্যন্ত অর্ডার এগোবে না');
    if (!canTransition(cur.status, to)) throw new HttpError(409, `${STATUS_BN[cur.status]} থেকে ${STATUS_BN[to]} করা যায় না`);
    if (to === 'cancelled') { await cancelInTx(c, orderId, by, note || 'বিক্রেতা/অ্যাডমিন কর্তৃক বাতিল'); return cur; }
    await exec('UPDATE orders SET status = ? WHERE id = ?', [to, orderId], c);
    if (to === 'out_for_delivery') await exec("UPDATE deliveries SET status = 'out_for_delivery' WHERE order_id = ?", [orderId], c);
    if (to === 'delivered') {
      await exec("UPDATE deliveries SET status = 'delivered', delivered_at = UTC_TIMESTAMP() WHERE order_id = ?", [orderId], c);
      if (cur.payment_method === 'cod') {        // cash collected by rider
        await exec("UPDATE orders SET payment_status = 'paid' WHERE id = ?", [orderId], c);
        await exec("UPDATE payments SET status = 'paid', verified_at = UTC_TIMESTAMP() WHERE order_id = ?", [orderId], c);
      }
      await exec('UPDATE products p JOIN (SELECT product_id, CEIL(SUM(quantity)) q FROM order_items WHERE order_id = ? GROUP BY product_id) t ON t.product_id = p.id SET p.sold_count = p.sold_count + t.q', [orderId], c);
    }
    await addHistory(c, orderId, to, by, note);
    return cur;
  });
  await notify(o.user_id, 'order', `অর্ডার ${o.order_number}: ${STATUS_BN[to]}`, note, `/orders/${orderId}`);
}

/** Cancels unpaid online orders after the payment window so stock is released. */
export async function expireUnpaidOrders(windowMin: number) {
  const stale = await query<any>("SELECT id, user_id, order_number FROM orders WHERE status = 'pending_payment' AND created_at < (UTC_TIMESTAMP() - INTERVAL ? MINUTE)", [windowMin]);
  for (const o of stale) {
    try {
      await tx((c) => cancelInTx(c, o.id, null, 'নির্ধারিত সময়ে পেমেন্ট হয়নি'));
      await notify(o.user_id, 'order', `অর্ডার ${o.order_number} বাতিল`, 'নির্ধারিত সময়ে পেমেন্ট না হওয়ায় অর্ডারটি বাতিল হয়েছে', `/orders/${o.id}`);
    } catch { /* already handled elsewhere */ }
  }
  return stale.length;
}
