import { PoolConnection } from 'mysql2/promise';
import { one, Q, pool } from '../db';
import { bad } from '../utils/errors';
import { couponDiscount } from './pricing';

export async function resolveCoupon(code: string, subtotal: number, c: Q = pool, lock = false) {
  const cp = await one<any>(`SELECT * FROM coupons WHERE code = ? AND is_active = 1 ${lock ? 'FOR UPDATE' : ''}`, [code.trim().toUpperCase()], c);
  if (!cp) throw bad('কুপন কোডটি সঠিক নয়');
  if (cp.expires_at && new Date(cp.expires_at) < new Date()) throw bad('কুপনের মেয়াদ শেষ');
  if (cp.max_uses != null && cp.used_count >= cp.max_uses) throw bad('কুপনটি আর ব্যবহার করা যাবে না');
  if (subtotal < cp.min_order) throw bad(`এই কুপনের জন্য ন্যূনতম অর্ডার ৳${cp.min_order}`);
  return { id: cp.id as number, code: cp.code as string, discount: couponDiscount(cp, subtotal) };
}
export type { PoolConnection };
