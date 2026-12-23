import { FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ErrorBox, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errMsg, fieldErrs } from '../lib/api';

const Shell = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="mx-auto max-w-md px-4 py-12"><div className="card p-7"><h1 className="text-3xl">{title}</h1>{children}</div></div>;

export function Login() {
  const { login } = useAuth(); const nav = useNavigate(); const loc = useLocation() as any;
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setErr(''); setBusy(true); try { const u = await login(email, password); nav(loc.state?.from ?? (u.role === 'customer' ? '/' : '/manage'), { replace: true }); } catch (er) { setErr(errMsg(er)); setBusy(false); } };
  return <Shell title="লগইন"><form onSubmit={submit} className="mt-5 space-y-4" noValidate>
    {err && <ErrorBox message={err} />}
    <Field label="ইমেইল"><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
    <Field label="পাসওয়ার্ড"><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
    <button className="btn-primary w-full" disabled={busy}>{busy ? 'অপেক্ষা করুন…' : 'লগইন করুন'}</button>
    <p className="text-center text-charcoal-soft">নতুন? <Link className="font-semibold text-forest underline" to="/register">অ্যাকাউন্ট খুলুন</Link></p></form></Shell>;
}

export function Register() {
  const { register } = useAuth(); const nav = useNavigate();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' }); const [err, setErr] = useState(''); const [fe, setFe] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => { e.preventDefault(); setErr(''); setFe({}); setBusy(true); try { await register(f); nav('/', { replace: true }); } catch (er) { setErr(errMsg(er)); setFe(fieldErrs(er)); setBusy(false); } };
  return <Shell title="অ্যাকাউন্ট খুলুন"><form onSubmit={submit} className="mt-5 space-y-4" noValidate>
    {err && <ErrorBox message={err} />}
    <Field label="পূর্ণ নাম" error={fe.name}><input className="input" autoComplete="name" value={f.name} onChange={set('name')} required /></Field>
    <Field label="ইমেইল" error={fe.email}><input className="input" type="email" autoComplete="email" value={f.email} onChange={set('email')} required /></Field>
    <Field label="মোবাইল নম্বর" error={fe.phone}><input className="input" inputMode="tel" autoComplete="tel" placeholder="01712345678" value={f.phone} onChange={set('phone')} required /></Field>
    <Field label="পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর, অক্ষর + সংখ্যা)" error={fe.password}><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} required /></Field>
    <button className="btn-primary w-full" disabled={busy}>{busy ? 'অপেক্ষা করুন…' : 'রেজিস্ট্রেশন করুন'}</button>
    <p className="text-center text-charcoal-soft">আগে থেকেই অ্যাকাউন্ট আছে? <Link className="font-semibold text-forest underline" to="/login">লগইন</Link></p></form></Shell>;
}
