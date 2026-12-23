import { FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorBox, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { api, errMsg, fieldErrs } from '../lib/api';
import { dateTime } from '../lib/format';
import { useZones } from './Cart';

const TABS = [['profile', 'প্রোফাইল'], ['addresses', 'ঠিকানা'], ['password', 'পাসওয়ার্ড'], ['notifications', 'নোটিফিকেশন']];

function Profile() {
  const { user, setUser } = useAuth(); const [f, setF] = useState({ name: user!.name, phone: user!.phone ?? '' }); const [m, setM] = useState(''); const [fe, setFe] = useState<Record<string, string>>({});
  const save = async (e: FormEvent) => { e.preventDefault(); setM(''); setFe({}); try { const r = await api.patch('/me/profile', f); setUser({ ...user!, ...r.data.user }); setM('সংরক্ষিত হয়েছে'); } catch (er) { setM(errMsg(er)); setFe(fieldErrs(er)); } };
  return <form onSubmit={save} className="card max-w-lg space-y-4 p-6"><Field label="নাম" error={fe.name}><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="ইমেইল"><input className="input" value={user!.email} disabled /></Field><Field label="মোবাইল" error={fe.phone}><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field><button className="btn-primary">সংরক্ষণ করুন</button>{m && <p role="status">{m}</p>}</form>;
}
function Password() {
  const [f, setF] = useState({ currentPassword: '', newPassword: '' }); const [m, setM] = useState<{ ok: boolean; t: string } | null>(null);
  const save = async (e: FormEvent) => { e.preventDefault(); try { await api.post('/me/password', f); setM({ ok: true, t: 'পাসওয়ার্ড বদলানো হয়েছে। অন্য ডিভাইস থেকে লগআউট হয়েছে।' }); setF({ currentPassword: '', newPassword: '' }); } catch (er) { setM({ ok: false, t: errMsg(er) }); } };
  return <form onSubmit={save} className="card max-w-lg space-y-4 p-6"><Field label="বর্তমান পাসওয়ার্ড"><input type="password" className="input" autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /></Field><Field label="নতুন পাসওয়ার্ড"><input type="password" className="input" autoComplete="new-password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /></Field><button className="btn-primary">পাসওয়ার্ড বদলান</button>{m && <p role="status" className={m.ok ? 'text-forest' : 'text-red-700'}>{m.t}</p>}</form>;
}
function Addresses() {
  const zones = useZones(); const [list, setList] = useState<any[]>([]); const blank = { label: 'বাসা', recipientName: '', phone: '', addressLine: '', area: '', zoneId: '' as any, isDefault: false };
  const [f, setF] = useState(blank); const [err, setErr] = useState(''); const load = () => api.get('/me/addresses').then((r) => setList(r.data.addresses));
  useEffect(() => { load(); }, []);
  const add = async (e: FormEvent) => { e.preventDefault(); setErr(''); try { await api.post('/me/addresses', { ...f, zoneId: f.zoneId ? Number(f.zoneId) : null }); setF(blank); load(); } catch (er) { setErr(errMsg(er)); } };
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return <div className="grid gap-6 md:grid-cols-2">
    <ul className="space-y-3">{list.map((a) => <li key={a.id} className="card p-4"><p className="font-semibold">{a.label}{a.is_default ? ' · ডিফল্ট' : ''}</p><p>{a.recipient_name} · {a.phone}</p><p className="text-charcoal-soft">{a.address_line}, {a.area}</p><button className="mt-2 text-sm font-semibold text-red-700" onClick={async () => { await api.delete(`/me/addresses/${a.id}`); load(); }}>মুছুন</button></li>)}{!list.length && <p className="text-charcoal-soft">কোনো ঠিকানা সংরক্ষিত নেই।</p>}</ul>
    <form onSubmit={add} className="card space-y-3 p-5"><h2 className="text-xl">নতুন ঠিকানা</h2>{err && <ErrorBox message={err} />}
      <Field label="লেবেল"><input className="input" value={f.label} onChange={s('label')} /></Field><Field label="প্রাপকের নাম"><input className="input" value={f.recipientName} onChange={s('recipientName')} /></Field><Field label="মোবাইল"><input className="input" value={f.phone} onChange={s('phone')} /></Field>
      <Field label="ঠিকানা"><input className="input" value={f.addressLine} onChange={s('addressLine')} /></Field><Field label="এলাকা"><input className="input" value={f.area} onChange={s('area')} /></Field>
      <Field label="ডেলিভারি জোন"><select className="input" value={f.zoneId} onChange={s('zoneId')}><option value="">নির্বাচন করুন</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></Field>
      <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-forest" checked={f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} /> ডিফল্ট ঠিকানা</label><button className="btn-primary">ঠিকানা যোগ করুন</button></form></div>;
}
function Notifications() {
  const [d, setD] = useState<any>(null); const { refreshUnread } = useRealtime();
  useEffect(() => { api.get('/me/notifications').then((r) => { setD(r.data); api.post('/me/notifications/read').then(refreshUnread); }); }, []); // eslint-disable-line
  if (!d) return null;
  return <ul className="max-w-2xl space-y-2">{d.items.map((n: any) => <li key={n.id}><Link to={n.link ?? '#'} className={`card block p-4 ${n.is_read ? '' : 'border-gold'}`}><p className="font-semibold">{n.title}</p>{n.body && <p className="text-charcoal-soft">{n.body}</p>}<p className="text-xs text-charcoal-soft">{dateTime(n.created_at)}</p></Link></li>)}{!d.items.length && <p className="text-charcoal-soft">কোনো নোটিফিকেশন নেই।</p>}</ul>;
}

export default function Dashboard() {
  const { user } = useAuth(); const [sp, setSp] = useSearchParams(); const tab = sp.get('tab') ?? 'profile';
  return (
    <div className="mx-auto max-w-5xl px-4 py-8"><h1 className="text-3xl">স্বাগতম, {user!.name}</h1>
      <div className="mt-4 flex flex-wrap gap-2">{user!.role === 'customer' && <Link to="/orders" className="btn-gold">আমার অর্ডার</Link>}{user!.role === 'customer' && <Link to="/wishlist" className="btn-ghost">উইশলিস্ট</Link>}{user!.role !== 'customer' && <Link to="/manage" className="btn-gold">ম্যানেজমেন্ট</Link>}</div>
      <div role="tablist" className="mt-6 flex gap-1 overflow-x-auto border-b border-forest/10">{TABS.filter(([k]) => k !== 'addresses' || user!.role === 'customer').map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setSp({ tab: k })} className={`min-h-[46px] whitespace-nowrap px-4 font-medium ${tab === k ? 'border-b-2 border-forest text-forest' : 'text-charcoal-soft'}`}>{t}</button>)}</div>
      <div className="mt-6">{tab === 'profile' && <Profile />}{tab === 'addresses' && <Addresses />}{tab === 'password' && <Password />}{tab === 'notifications' && <Notifications />}</div>
    </div>
  );
}
