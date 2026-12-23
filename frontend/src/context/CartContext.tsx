import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

export interface CartItem { id: number; productId: number; variantId: number | null; name: string; image: string | null; unit: string; variantName: string | null; unitPrice: number; quantity: number; lineTotal: number; stock: number; available: boolean }
export interface CartData { items: CartItem[]; subtotal: number; deliveryFee: number; total: number; zone: any; issues: string[]; count: number }
const empty: CartData = { items: [], subtotal: 0, deliveryFee: 0, total: 0, zone: null, issues: [], count: 0 };
interface Ctx { cart: CartData; zoneId?: number; setZoneId: (z?: number) => void; refresh: () => Promise<void>; add: (productId: number, quantity: number, variantId?: number | null) => Promise<void>; update: (id: number, q: number) => Promise<void>; remove: (id: number) => Promise<void>; setVariant: (id: number, v: number | null) => Promise<void> }
const CartCtx = createContext<Ctx>(null!);
export const useCart = () => useContext(CartCtx);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<CartData>(empty);
  const [zoneId, setZoneId] = useState<number | undefined>();
  const refresh = useCallback(async () => {
    if (!user || user.role !== 'customer') return setCart(empty);
    const r = await api.get('/cart', { params: { zoneId } }); setCart(r.data);
  }, [user, zoneId]);
  useEffect(() => { refresh().catch(() => setCart(empty)); }, [refresh]);
  const after = async (p: Promise<any>) => { await p; await refresh(); };
  return (
    <CartCtx.Provider value={{ cart, zoneId, setZoneId, refresh,
      add: (productId, quantity, variantId) => after(api.post('/cart/items', { productId, quantity, variantId: variantId ?? null })),
      update: (id, q) => after(api.patch(`/cart/items/${id}`, { quantity: q })),
      remove: (id) => after(api.delete(`/cart/items/${id}`)),
      setVariant: (id, v) => after(api.patch(`/cart/items/${id}/variant`, { variantId: v })) }}>
      {children}
    </CartCtx.Provider>
  );
}
