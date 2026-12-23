import { describe, expect, it } from 'vitest';
import { canTransition, couponDiscount, deliveryFeeFor, validQuantity } from '../services/pricing';

describe('pricing & order rules', () => {
  it('applies free-delivery threshold', () => {
    expect(deliveryFeeFor({ fee: 80, free_over: 2500 }, 2499)).toBe(80);
    expect(deliveryFeeFor({ fee: 80, free_over: 2500 }, 2500)).toBe(0);
    expect(deliveryFeeFor({ fee: 150, free_over: null }, 99999)).toBe(150);
  });
  it('caps coupon discounts', () => {
    expect(couponDiscount({ type: 'percent', value: 10, max_discount: 300 }, 5000)).toBe(300);
    expect(couponDiscount({ type: 'percent', value: 10, max_discount: 300 }, 1200)).toBe(120);
    expect(couponDiscount({ type: 'fixed', value: 100, max_discount: null }, 60)).toBe(60);
  });
  it('validates quantities by unit', () => {
    expect(validQuantity('kg', 1.5)).toBe(true);
    expect(validQuantity('kg', 1.3)).toBe(false);
    expect(validQuantity('piece', 2.5)).toBe(false);
    expect(validQuantity('piece', 3)).toBe(true);
    expect(validQuantity('kg', 0)).toBe(false);
    expect(validQuantity('kg', 101)).toBe(false);
  });
  it('only allows forward order transitions', () => {
    expect(canTransition('placed', 'confirmed')).toBe(true);
    expect(canTransition('placed', 'delivered')).toBe(false);
    expect(canTransition('delivered', 'cancelled')).toBe(false);
    expect(canTransition('pending_payment', 'confirmed')).toBe(false);
  });
});
