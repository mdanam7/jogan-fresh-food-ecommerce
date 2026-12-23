import { Check, FileText, MessageCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBox, ProductImage, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { api, errMsg } from '../lib/api';
import { bdt, dateTime, METHOD_BN, PAY_STATUS_BN, STATUS_BN, UNIT } from '../lib/format';
import { statusTone } from './Orders';

const STEPS = ['placed', 'confirmed', 'processing', 'preparing', 'out_for_delivery', 'delivered'];

export function Timeline({ status, history }: { status: string; history: any[] }) {
  if (status === 'cancelled') return <div role="alert" className="rounded-xl bg-red-50 p-4 font-semibold text-red-800">এই অর্ডারটি বাতিল করা হয়েছে</div>;
  const idx = STEPS.indexOf(status); const at = (s: string) => history.find((h) => h.status === s)?.created_at;
  return (
    <ol className="grid gap-4 sm:grid-cols-6" aria-label="অর্ডারের অগ্রগতি">
      {STEPS.map((s, i) => {
        const done = i <= idx;
        return <li key={s} className="flex items-start gap-3 sm:flex-col sm:items-center sm:text-center" aria-current={i === idx ? 'step' : undefined}>
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 ${done ? 'border-forest bg-forest text-white' : 'border-charcoal/20 bg-white text-charcoal/30'}`}>{done ? <Check size={20} /> : i + 1}</span>
          <span><span className={`block font-medium ${done ? 'text-forest' : 'text-charcoal-soft'}`}>{STATUS_BN[s]}</span>{at(s) && <span className="block text-xs text-charcoal-soft">{dateTime(at(s))}</span>}</span>
        </li>;
      })}
    </ol>
  );
}

export default function OrderDetail() {
  const { id } = useParams(); const { user } = useAuth(); const nav = useNavigate(); const { socket } = useRealtime();
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get(`/orders/${id}`).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))), [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!socket) return; const h = (n: any) => { if (n.link === `/orders/${id}`) load(); }; socket.on('notification:new', h); return () => { socket.off('notification:new', h); }; }, [socket, id, load]);
  if (err) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorBox message={err} /></div>;
  if (!d) return <Spinner />;
  const o = d.order; const customer = user?.role === 'customer';
  const act = async (f: () => Promise<any>) => { setBusy(true); setErr(''); try { await f(); await load(); } catch (e) { setErr(errMsg(e)); } setBusy(false); };
  const pay = async () => { try { const r = await api.post(`/payments/orders/${id}/session`); nav(r.data.redirectUrl); } catch (e) { setErr(errMsg(e)); } };
  const help = async () => { const r = await api.post('/conversations', { kind: 'order', orderId: o.id }); nav(`/messages?c=${r.data.id}`); };
  const canCancel = customer && ['pending_payment', 'placed', 'confirmed'].includes(o.status);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl">অর্ডার {o.order_number}</h1><p className="text-charcoal-soft">{dateTime(o.created_at)}</p></div><span className={`chip text-base ${statusTone(o.status)}`}>{STATUS_BN[o.status]}</span></div>
      {err && <div className="mt-3"><ErrorBox message={err} /></div>}
      {o.status === 'pending_payment' && customer && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold bg-gold-soft p-4"><p className="font-medium">পেমেন্ট সম্পন্ন হয়নি। ৩০ মিনিটের মধ্যে পেমেন্ট না করলে অর্ডার বাতিল হবে।</p><button className="btn-gold" onClick={pay}>এখনই পেমেন্ট করুন</button></div>}
      <section className="card mt-6 p-6"><Timeline status={o.status} history={d.history} />{d.delivery?.estimated_at && !['delivered', 'cancelled'].includes(o.status) && <p className="mt-5 text-center text-charcoal-soft">আনুমানিক ডেলিভারি: <b>{dateTime(d.delivery.estimated_at)}</b></p>}</section>
      {!customer && d.nextStatuses.length > 0 && <section className="card mt-4 flex flex-wrap items-center gap-3 p-4"><span className="font-semibold">স্ট্যাটাস আপডেট:</span>{d.nextStatuses.map((s: string) => <button key={s} disabled={busy} className={s === 'cancelled' ? 'btn-danger' : 'btn-primary'} onClick={() => act(async () => { if (s === 'cancelled' && !confirm('অর্ডার বাতিল করবেন?')) return; await api.patch(`/manage/orders/${o.id}/status`, { status: s }); })}>{STATUS_BN[s]}</button>)}</section>}
      <div className="mt-6 grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <section className="card p-5"><h2 className="text-xl">পণ্যসমূহ</h2><ul className="mt-3 divide-y divide-forest/10">{d.items.map((i: any) => (
          <li key={i.id} className="flex gap-3 py-3"><Link to={`/products/${i.product_id}`} className="h-16 w-20 shrink-0 overflow-hidden rounded-lg"><ProductImage src={i.image} name={i.name_snapshot} className="h-full w-full" /></Link>
            <div className="flex-1"><p className="font-medium">{i.name_snapshot}{i.variant_name ? ` (${i.variant_name})` : ''}</p><p className="text-sm text-charcoal-soft">{bdt(i.unit_price)} × {Number(i.quantity).toLocaleString('bn-BD')} {UNIT[i.unit]}</p>{customer && o.status === 'delivered' && !i.review_id && <Link className="text-sm font-semibold text-forest underline" to={`/products/${i.product_id}`}>রিভিউ দিন</Link>}</div><b>{bdt(i.line_total)}</b></li>))}</ul>
          <div className="mt-3 space-y-1 border-t border-forest/10 pt-3"><p className="flex justify-between"><span>সাবটোটাল</span>{bdt(o.subtotal)}</p>{o.discount > 0 && <p className="flex justify-between"><span>ছাড়</span>−{bdt(o.discount)}</p>}<p className="flex justify-between"><span>ডেলিভারি</span>{o.delivery_fee ? bdt(o.delivery_fee) : 'ফ্রি'}</p><p className="flex justify-between text-xl font-semibold text-forest"><span>মোট</span>{bdt(o.total)}</p></div></section>
        <div className="space-y-6">
          <section className="card p-5"><h2 className="text-xl">পেমেন্ট</h2><p className="mt-2">{METHOD_BN[o.payment_method]}</p><p className="font-semibold">{PAY_STATUS_BN[o.payment_status]}</p>{d.payment?.transaction_id && <p className="text-sm text-charcoal-soft">ট্রানজেকশন আইডি: {d.payment.transaction_id}</p>}</section>
          <section className="card p-5"><h2 className="text-xl">ডেলিভারি ঠিকানা</h2><p className="mt-2 font-medium">{o.recipient_name}</p>{o.phone && <p>{o.phone}</p>}{o.address_line && <p>{o.address_line}</p>}<p>{o.area}{o.zone_name ? ` · ${o.zone_name}` : ''}</p>{o.notes && <p className="mt-2 text-sm text-charcoal-soft">নির্দেশনা: {o.notes}</p>}</section>
          <div className="flex flex-wrap gap-2"><Link to={`/orders/${o.id}/invoice`} className="btn-ghost"><FileText size={18} /> ইনভয়েস</Link>{customer && <button className="btn-ghost" onClick={help}><MessageCircle size={18} /> সহায়তা</button>}{canCancel && <button disabled={busy} className="btn-danger" onClick={() => act(async () => { if (confirm('অর্ডার বাতিল করবেন?')) await api.post(`/orders/${o.id}/cancel`, {}); })}>বাতিল করুন</button>}</div>
        </div>
      </div>
      {o.cancel_reason && <p className="mt-4 text-sm text-charcoal-soft">বাতিলের কারণ: {o.cancel_reason}</p>}
    </div>
  );
}
