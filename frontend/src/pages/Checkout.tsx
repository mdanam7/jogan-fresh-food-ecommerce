import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Empty, ErrorBox, Field, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api, errMsg, fieldErrs } from '../lib/api';
import { bdt, METHOD_BN } from '../lib/format';
import { useZones } from './Cart';

export default function Checkout() {
  const { user } = useAuth(); const { cart, zoneId, setZoneId, refresh } = useCart(); const nav = useNavigate(); const zones = useZones();
  const key = useRef(crypto.randomUUID());
  const [f, setF] = useState({ recipientName: user?.name ?? '', phone: user?.phone ?? '', email: user?.email ?? '', addressLine: '', area: '', notes: '' });
  const [method, setMethod] = useState('cod'); const [coupon, setCoupon] = useState(''); const [cp, setCp] = useState<{ code: string; discount: number } | null>(null);
  const [save, setSave] = useState(true); const [addrs, setAddrs] = useState<any[]>([]); const [err, setErr] = useState(''); const [fe, setFe] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  useEffect(() => { refresh(); api.get('/me/addresses').then((r) => setAddrs(r.data.addresses)); }, []); // eslint-disable-line
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const useAddr = (a: any) => { setF({ ...f, recipientName: a.recipient_name, phone: a.phone, addressLine: a.address_line, area: a.area }); if (a.zone_id) setZoneId(a.zone_id); };
  const applyCoupon = async () => { setErr(''); try { const r = await api.post('/coupons/validate', { code: coupon, subtotal: cart.subtotal }); setCp(r.data); } catch (e) { setCp(null); setErr(errMsg(e)); } };
  if (!cart.items.length && !busy) return <div className="mx-auto max-w-3xl px-4 py-10"><Empty title="কার্ট খালি" action={<Link to="/products" className="btn-primary">পণ্য দেখুন</Link>} /></div>;
  const total = Math.max(0, cart.total - (cp?.discount ?? 0));
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setFe({});
    if (!zoneId) return setErr('ডেলিভারি এলাকা নির্বাচন করুন');
    setBusy(true);
    try {
      const r = await api.post('/orders/checkout', { ...f, zoneId, paymentMethod: method, couponCode: cp?.code ?? '', saveAddress: save, idempotencyKey: key.current, notes: f.notes || undefined });
      await refresh();
      if (r.data.payment) nav(r.data.payment.redirectUrl); else nav(`/orders/${r.data.order.id}/confirmation`);
    } catch (er) { setErr(errMsg(er)); setFe(fieldErrs(er)); setBusy(false); refresh(); }
  };
  return (
    <form onSubmit={submit} className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-[1fr_380px]" noValidate>
      <div className="space-y-6">
        <h1 className="text-3xl">চেকআউট</h1>
        {err && <ErrorBox message={err} />}
        <section className="card space-y-4 p-5"><h2 className="text-xl">ডেলিভারির তথ্য</h2>
          {addrs.length > 0 && <div className="flex flex-wrap gap-2">{addrs.map((a) => <button type="button" key={a.id} className="chip border border-forest/30 hover:bg-forest-mist" onClick={() => useAddr(a)}>{a.label} — {a.area}</button>)}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="নাম" error={fe.recipientName}><input className="input" value={f.recipientName} onChange={set('recipientName')} required autoComplete="name" /></Field>
            <Field label="মোবাইল নম্বর" error={fe.phone}><input className="input" inputMode="tel" value={f.phone} onChange={set('phone')} required autoComplete="tel" placeholder="01712345678" /></Field>
            <Field label="ইমেইল" error={fe.email}><input className="input" type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></Field>
            <Field label="ডেলিভারি এলাকা (জোন)"><select className="input" required value={zoneId ?? ''} onChange={(e) => setZoneId(e.target.value ? Number(e.target.value) : undefined)}><option value="">নির্বাচন করুন</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></Field>
          </div>
          <Field label="পূর্ণ ঠিকানা" error={fe.addressLine}><input className="input" value={f.addressLine} onChange={set('addressLine')} required autoComplete="street-address" placeholder="বাড়ি, রোড, ফ্ল্যাট নম্বর" /></Field>
          <Field label="এলাকার নাম" error={fe.area}><input className="input" value={f.area} onChange={set('area')} required placeholder="যেমন: ধানমন্ডি" /></Field>
          <Field label="অতিরিক্ত নির্দেশনা (ঐচ্ছিক)"><textarea className="input" rows={2} maxLength={500} value={f.notes} onChange={set('notes')} /></Field>
          <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-forest" checked={save} onChange={(e) => setSave(e.target.checked)} /> এই ঠিকানা সংরক্ষণ করুন</label>
        </section>
        <section className="card space-y-3 p-5"><h2 className="text-xl">পেমেন্ট পদ্ধতি</h2>
          {(['cod', 'bkash', 'nagad', 'card'] as const).map((m) => (
            <label key={m} className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border p-3 ${method === m ? 'border-forest bg-forest-mist' : 'border-charcoal/15'}`}>
              <input type="radio" name="pay" className="h-5 w-5 accent-forest" checked={method === m} onChange={() => setMethod(m)} />
              <span className="flex-1 font-medium">{METHOD_BN[m]}</span>{m !== 'cod' && <span className="chip bg-gold-soft text-gold-dark">সেন্ডবক্স (টেস্ট)</span>}
            </label>))}
          {method !== 'cod' && <p className="text-sm text-charcoal-soft">অর্ডার দেওয়ার পর পেমেন্ট পাতায় যাবেন। পেমেন্ট সম্পন্ন না হলে ৩০ মিনিট পর অর্ডার স্বয়ংক্রিয়ভাবে বাতিল হয়ে যায়।</p>}
        </section>
      </div>
      <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-24">
        <h2 className="text-xl">অর্ডার সারাংশ</h2>
        <ul className="divide-y divide-forest/10 text-sm">{cart.items.map((i) => <li key={i.id} className="flex justify-between gap-2 py-2"><span>{i.name}{i.variantName ? ` (${i.variantName})` : ''} × {i.quantity.toLocaleString('bn-BD')}</span><span>{bdt(i.lineTotal)}</span></li>)}</ul>
        <div className="flex gap-2"><input className="input" placeholder="কুপন কোড" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} aria-label="কুপন কোড" /><button type="button" className="btn-ghost" onClick={applyCoupon} disabled={!coupon}>প্রয়োগ</button></div>
        {cp && <p className="font-medium text-forest">কুপন {cp.code}: −{bdt(cp.discount)}</p>}
        <div className="flex justify-between"><span>সাবটোটাল</span><span>{bdt(cart.subtotal)}</span></div>
        <div className="flex justify-between"><span>ডেলিভারি</span><span>{zoneId ? (cart.deliveryFee ? bdt(cart.deliveryFee) : 'ফ্রি') : '—'}</span></div>
        <div className="flex justify-between border-t border-forest/10 pt-3 text-xl font-semibold text-forest"><span>মোট</span><span>{bdt(total)}</span></div>
        <p className="text-xs text-charcoal-soft">চূড়ান্ত মূল্য সার্ভারে পুনরায় হিসাব করা হয়।</p>
        <button className="btn-primary w-full" disabled={busy || cart.issues.length > 0}>{busy ? <Spinner label="অপেক্ষা করুন…" /> : method === 'cod' ? 'অর্ডার নিশ্চিত করুন' : 'পেমেন্টে যান'}</button>
      </aside>
    </form>
  );
}
