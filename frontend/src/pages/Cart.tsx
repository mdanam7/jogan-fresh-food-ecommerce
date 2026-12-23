import { Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Empty, ErrorBox, ProductImage, Spinner } from '../components/ui';
import { useCart } from '../context/CartContext';
import { api, errMsg } from '../lib/api';
import { bdt, UNIT } from '../lib/format';

export function useZones() { const [zones, setZones] = useState<any[]>([]); useEffect(() => { api.get('/delivery/zones').then((r) => setZones(r.data.zones)); }, []); return zones; }

export default function Cart() {
  const { cart, update, remove, setVariant, zoneId, setZoneId, refresh } = useCart(); const nav = useNavigate(); const zones = useZones();
  const [err, setErr] = useState(''); const [variants, setVariants] = useState<Record<number, any[]>>({});
  useEffect(() => { refresh(); }, []); // eslint-disable-line
  useEffect(() => { cart.items.forEach((i) => { if (!variants[i.productId]) api.get(`/products/${i.productId}`).then((r) => setVariants((v) => ({ ...v, [i.productId]: r.data.variants }))); }); }, [cart.items]); // eslint-disable-line
  const run = async (f: () => Promise<void>) => { setErr(''); try { await f(); } catch (e) { setErr(errMsg(e)); } };
  if (!cart.items.length) return <div className="mx-auto max-w-3xl px-4 py-10"><Empty title="আপনার কার্ট খালি" hint="পছন্দের পণ্য কার্টে যোগ করুন।" action={<Link to="/products" className="btn-primary">পণ্য দেখুন</Link>} /></div>;
  const blocked = cart.issues.length > 0;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl">আপনার কার্ট</h1>
      {err && <div className="mt-4"><ErrorBox message={err} /></div>}
      {blocked && <div className="mt-4 rounded-xl border border-gold bg-gold-soft p-4" role="alert"><p className="font-semibold">চেকআউটের আগে এগুলো ঠিক করুন:</p><ul className="list-disc pl-5">{cart.issues.map((i) => <li key={i}>{i}</li>)}</ul></div>}
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
        <ul className="space-y-3">
          {cart.items.map((i) => {
            const step = i.unit === 'piece' ? 1 : 0.5;
            return (
              <li key={i.id} className="card flex gap-4 p-4">
                <Link to={`/products/${i.productId}`} className="h-24 w-28 shrink-0 overflow-hidden rounded-xl"><ProductImage src={i.image} name={i.name} className="h-full w-full" /></Link>
                <div className="flex-1">
                  <div className="flex justify-between gap-2"><Link to={`/products/${i.productId}`} className="text-lg font-semibold hover:text-forest">{i.name}</Link><button aria-label={`${i.name} সরান`} className="text-red-700" onClick={() => run(() => remove(i.id))}><Trash2 size={20} /></button></div>
                  {(variants[i.productId]?.length ?? 0) > 0 && <select aria-label="প্রসেসিং" className="input mt-1 !min-h-[40px] w-auto py-1" value={i.variantId ?? ''} onChange={(e) => run(() => setVariant(i.id, e.target.value ? Number(e.target.value) : null))}><option value="">কোনো প্রসেসিং নয়</option>{variants[i.productId].map((v) => <option key={v.id} value={v.id}>{v.name_bn}{v.extra_fee > 0 ? ` (+${bdt(v.extra_fee)})` : ''}</option>)}</select>}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-xl border border-charcoal/20">
                      <button className="grid h-11 w-11 place-items-center" aria-label="কমান" disabled={i.quantity <= step} onClick={() => run(() => update(i.id, i.quantity - step))}><Minus size={16} /></button>
                      <span className="min-w-16 text-center font-semibold">{i.quantity.toLocaleString('bn-BD')} {UNIT[i.unit]}</span>
                      <button className="grid h-11 w-11 place-items-center" aria-label="বাড়ান" disabled={i.quantity + step > 100} onClick={() => run(() => update(i.id, i.quantity + step))}><Plus size={16} /></button>
                    </div>
                    <p className="text-sm text-charcoal-soft">{bdt(i.unitPrice)} / {UNIT[i.unit]}</p><p className="text-lg font-semibold text-forest">{bdt(i.lineTotal)}</p>
                  </div>
                  {!i.available && <p className="mt-1 text-sm font-medium text-red-700">স্টক পর্যাপ্ত নয় (আছে {i.stock.toLocaleString('bn-BD')})</p>}
                </div>
              </li>
            );
          })}
        </ul>
        <aside className="card h-fit space-y-3 p-5">
          <h2 className="text-xl">অর্ডার সারাংশ</h2>
          <div><span className="label">ডেলিভারি এলাকা</span><select className="input" value={zoneId ?? ''} onChange={(e) => setZoneId(e.target.value ? Number(e.target.value) : undefined)}><option value="">এলাকা নির্বাচন করুন</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div>
          <div className="flex justify-between"><span>সাবটোটাল</span><span>{bdt(cart.subtotal)}</span></div>
          <div className="flex justify-between"><span>ডেলিভারি চার্জ</span><span>{zoneId ? (cart.deliveryFee ? bdt(cart.deliveryFee) : 'ফ্রি') : 'এলাকা নির্বাচন করুন'}</span></div>
          {cart.zone && <p className="text-sm text-charcoal-soft">আনুমানিক ডেলিভারি: {cart.zone.est_hours.toLocaleString('bn-BD')} ঘণ্টার মধ্যে{cart.zone.free_over ? ` · ${bdt(cart.zone.free_over)} এর বেশি কিনলে ফ্রি ডেলিভারি` : ''}</p>}
          <div className="flex justify-between border-t border-forest/10 pt-3 text-xl font-semibold text-forest"><span>মোট</span><span>{bdt(cart.total)}</span></div>
          <button className="btn-primary w-full" disabled={blocked} onClick={() => nav('/checkout')}>চেকআউটে যান</button>
        </aside>
      </div>
    </div>
  );
}
