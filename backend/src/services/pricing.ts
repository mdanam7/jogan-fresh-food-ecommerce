export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function deliveryFeeFor(zone: { fee: number; free_over: number | null }, subtotal: number) {
  return zone.free_over != null && subtotal >= zone.free_over ? 0 : zone.fee;
}

export function couponDiscount(c: { type: 'percent' | 'fixed'; value: number; max_discount: number | null }, subtotal: number) {
  let d = c.type === 'percent' ? (subtotal * c.value) / 100 : c.value;
  if (c.max_discount != null) d = Math.min(d, c.max_discount);
  return round2(Math.min(d, subtotal));
}

/** kg/dozen may use half steps; pieces must be whole numbers. */
export function validQuantity(unit: string, q: number) {
  if (!Number.isFinite(q) || q <= 0 || q > 100) return false;
  return unit === 'piece' ? Number.isInteger(q) : Math.round(q * 2) === q * 2;
}

export type OrderStatus = 'pending_payment' | 'placed' | 'confirmed' | 'processing' | 'preparing' | 'out_for_delivery' | 'delivered' | 'cancelled';
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: [],
  placed: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['preparing', 'cancelled'],
  preparing: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};
export const canTransition = (from: OrderStatus, to: OrderStatus) => NEXT_STATUS[from]?.includes(to) ?? false;
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ['pending_payment', 'placed', 'confirmed'];
