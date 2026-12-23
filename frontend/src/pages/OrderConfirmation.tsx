import { CheckCircle2, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorBox, Spinner } from '../components/ui';
import { api, errMsg } from '../lib/api';
import { bdt, METHOD_BN, STATUS_BN } from '../lib/format';

export default function OrderConfirmation() {
  const { id } = useParams(); const [d, setD] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { api.post(`/payments/orders/${id}/verify`).catch(() => undefined).finally(() => api.get(`/orders/${id}`).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e)))); }, [id]);
  if (err) return <div className="mx-auto max-w-xl px-4 py-10"><ErrorBox message={err} /></div>;
  if (!d) return <Spinner label="পেমেন্ট যাচাই করা হচ্ছে…" />;
  const o = d.order; const ok = o.status !== 'pending_payment' && o.status !== 'cancelled';
  return (
    <div className="mx-auto max-w-xl px-4 py-12 text-center">
      {ok ? <CheckCircle2 className="mx-auto h-16 w-16 text-forest" /> : <Clock className="mx-auto h-16 w-16 text-gold-dark" />}
      <h1 className="mt-4 text-3xl">{ok ? 'ধন্যবাদ! অর্ডার গৃহীত হয়েছে' : 'অর্ডার সম্পন্ন হয়নি'}</h1>
      <div className="card mt-6 space-y-2 p-6 text-left">
        <p className="flex justify-between"><span>অর্ডার নম্বর</span><b>{o.order_number}</b></p>
        <p className="flex justify-between"><span>স্ট্যাটাস</span><b>{STATUS_BN[o.status]}</b></p>
        <p className="flex justify-between"><span>পেমেন্ট</span><b>{METHOD_BN[o.payment_method]}{d.payment?.transaction_id ? ` · ${d.payment.transaction_id}` : ''}</b></p>
        <p className="flex justify-between"><span>মোট</span><b className="text-forest">{bdt(o.total)}</b></p>
        {d.delivery?.estimated_at && ok && <p className="flex justify-between"><span>আনুমানিক ডেলিভারি</span><b>{new Date(d.delivery.estimated_at).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</b></p>}
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><Link to={`/orders/${o.id}`} className="btn-primary">অর্ডার ট্র্যাক করুন</Link><Link to="/products" className="btn-ghost">কেনাকাটা চালিয়ে যান</Link></div>
    </div>
  );
}
