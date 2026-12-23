import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, ErrorBox, Pagination, Spinner } from '../components/ui';
import { api, errMsg } from '../lib/api';
import { bdt, dateTime, STATUS_BN } from '../lib/format';

export const statusTone = (s: string) => s === 'delivered' ? 'bg-forest-mist text-forest' : s === 'cancelled' ? 'bg-red-100 text-red-800' : s === 'pending_payment' ? 'bg-gold-soft text-gold-dark' : 'bg-blue-50 text-blue-800';

export default function Orders() {
  const [page, setPage] = useState(1); const [d, setD] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { api.get('/orders', { params: { page } }).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, [page]);
  return (
    <div className="mx-auto max-w-4xl px-4 py-8"><h1 className="text-3xl">আমার অর্ডার</h1>
      {err ? <ErrorBox message={err} /> : !d ? <Spinner /> : !d.items.length ? <Empty title="এখনও কোনো অর্ডার নেই" action={<Link to="/products" className="btn-primary">কেনাকাটা শুরু করুন</Link>} /> : (
        <><ul className="mt-6 space-y-3">{d.items.map((o: any) => (
          <li key={o.id}><Link to={`/orders/${o.id}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 hover:border-gold">
            <div><p className="font-semibold">{o.order_number}</p><p className="max-w-md truncate text-sm text-charcoal-soft">{o.names}</p><p className="text-sm text-charcoal-soft">{dateTime(o.created_at)}</p></div>
            <div className="text-right"><span className={`chip ${statusTone(o.status)}`}>{STATUS_BN[o.status]}</span><p className="mt-1 text-lg font-semibold text-forest">{bdt(o.total)}</p></div>
          </Link></li>))}</ul><Pagination page={page} pages={d.pages} onChange={setPage} /></>)}
    </div>
  );
}
