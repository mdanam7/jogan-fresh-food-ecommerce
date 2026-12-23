import { FlaskConical } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ErrorBox, Field, Spinner } from '../components/ui';
import { api, errMsg } from '../lib/api';
import { bdt, METHOD_BN } from '../lib/format';

/** Hosted-page stand-in for bKash / Nagad / card. Clearly a SANDBOX: no real money moves. */
export default function SandboxPay() {
  const { ref } = useParams(); const nav = useNavigate();
  const [s, setS] = useState<any>(null); const [wallet, setWallet] = useState(''); const [pin, setPin] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { api.get(`/payments/sandbox/${ref}`).then((r) => { setS(r.data); if (r.data.status === 'paid') nav(`/orders/${r.data.orderId}/confirmation`, { replace: true }); }).catch((e) => setErr(errMsg(e))); }, [ref, nav]);
  const pay = async (e: FormEvent) => { e.preventDefault(); setErr(''); setBusy(true); try { const r = await api.post(`/payments/sandbox/${ref}/confirm`, { wallet, pin }); nav(`/orders/${r.data.orderId}/confirmation`); } catch (er) { setErr(errMsg(er)); setBusy(false); } };
  const cancel = async () => { try { const r = await api.post(`/payments/sandbox/${ref}/cancel`); nav(`/orders/${r.data.orderId}`); } catch (e) { setErr(errMsg(e)); } };
  if (!s && !err) return <Spinner />;
  if (!s) return <div className="mx-auto max-w-lg px-4 py-10"><ErrorBox message={err} /></div>;
  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="mb-4 flex items-start gap-3 rounded-xl border-2 border-dashed border-gold bg-gold-soft p-4"><FlaskConical className="shrink-0 text-gold-dark" /><div><p className="font-bold text-gold-dark">সেন্ডবক্স — টেস্ট মোড</p><p className="text-sm">এটি পরীক্ষামূলক গেটওয়ে। কোনো আসল টাকা কাটা হবে না। টেস্ট ওয়ালেট: <b>{s.testWallet}</b> · {s.testPinHint}</p></div></div>
      <form onSubmit={pay} className="card space-y-4 p-6">
        <h1 className="text-2xl">{METHOD_BN[s.provider]} পেমেন্ট</h1>
        <p className="flex justify-between text-lg"><span>অর্ডার {s.orderNumber}</span><b className="text-forest">{bdt(s.amount)}</b></p>
        {err && <ErrorBox message={err} />}
        <Field label="ওয়ালেট / অ্যাকাউন্ট নম্বর"><input className="input" inputMode="numeric" value={wallet} onChange={(e) => setWallet(e.target.value)} required autoComplete="off" /></Field>
        <Field label="PIN"><input className="input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} required autoComplete="off" /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'যাচাই করা হচ্ছে…' : `${bdt(s.amount)} পরিশোধ করুন`}</button>
        <button type="button" className="btn-danger w-full" onClick={cancel}>পেমেন্ট বাতিল করুন</button>
      </form>
    </div>
  );
}
