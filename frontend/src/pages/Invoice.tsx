import { Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorBox, Spinner } from '../components/ui';
import { api, errMsg } from '../lib/api';
import { bdt, dateTime, METHOD_BN, PAY_STATUS_BN, UNIT } from '../lib/format';

export default function Invoice() {
  const { id } = useParams(); const [d, setD] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { api.get(`/orders/${id}/invoice`).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, [id]);
  if (err) return <div className="mx-auto max-w-xl p-8"><ErrorBox message={err} /></div>;
  if (!d) return <Spinner />;
  const o = d.order;
  return (
    <div className="mx-auto max-w-3xl bg-white p-8 print:p-0">
      <div className="mb-6 flex justify-between print:hidden"><Link to={`/orders/${id}`} className="btn-ghost">← ফিরে যান</Link><button className="btn-primary" onClick={() => window.print()}><Printer size={18} /> প্রিন্ট / PDF</button></div>
      <header className="flex justify-between border-b-2 border-forest pb-4"><div><p className="font-bn text-3xl font-bold text-forest">{d.company.name}</p><p className="text-sm text-charcoal-soft">{d.company.tagline}</p></div><div className="text-right"><p className="text-xl font-semibold">ইনভয়েস</p><p>{o.order_number}</p><p className="text-sm">{dateTime(o.created_at)}</p></div></header>
      <section className="my-5 grid grid-cols-2 gap-4"><div><p className="font-semibold">বিল টু</p><p>{o.recipient_name}</p><p>{o.phone}</p><p>{o.address_line}, {o.area}</p></div><div className="text-right"><p>পেমেন্ট: {METHOD_BN[o.payment_method]}</p><p>অবস্থা: {PAY_STATUS_BN[o.payment_status]}</p>{d.payment?.transaction_id && <p className="text-sm">TrxID: {d.payment.transaction_id}</p>}</div></section>
      <table className="w-full text-left"><thead className="border-b border-charcoal/30"><tr><th className="py-2">পণ্য</th><th>একক মূল্য</th><th>পরিমাণ</th><th className="text-right">মোট</th></tr></thead>
        <tbody>{d.items.map((i: any) => <tr key={i.id} className="border-b border-charcoal/10"><td className="py-2">{i.name_snapshot}{i.variant_name ? ` (${i.variant_name})` : ''}</td><td>{bdt(i.unit_price)}</td><td>{Number(i.quantity).toLocaleString('bn-BD')} {UNIT[i.unit]}</td><td className="text-right">{bdt(i.line_total)}</td></tr>)}</tbody></table>
      <div className="ml-auto mt-4 w-64 space-y-1"><p className="flex justify-between"><span>সাবটোটাল</span>{bdt(o.subtotal)}</p>{o.discount > 0 && <p className="flex justify-between"><span>ছাড়</span>−{bdt(o.discount)}</p>}<p className="flex justify-between"><span>ডেলিভারি</span>{bdt(o.delivery_fee)}</p><p className="flex justify-between border-t border-charcoal/30 pt-1 text-xl font-bold"><span>মোট</span>{bdt(o.total)}</p></div>
      <p className="mt-10 text-center text-sm text-charcoal-soft">{d.company.address} · {d.company.phone}</p>
    </div>
  );
}
