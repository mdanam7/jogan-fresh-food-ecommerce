import { AlertTriangle, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, ErrorBox, Field, Pagination, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, errMsg } from '../lib/api';
import { bdt, dateTime, STATUS_BN, UNIT } from '../lib/format';
import { statusTone } from './Orders';

type Variant = { id?: number; nameBn: string; extraFee: number };
const blank = { nameBn: '', nameEn: '', subcategoryId: '' as any, description: '', price: '', priceUnit: 'kg', origin: '', weightInfo: '', productType: '', status: 'active', stock: '0', lowStockThreshold: '5' };

function ProductForm({ editing, cats, onDone }: { editing: any | null; cats: any[]; onDone: () => void }) {
  const [f, setF] = useState<any>(blank); const [variants, setVariants] = useState<Variant[]>([]); const [images, setImages] = useState<any[]>([]); const [err, setErr] = useState(''); const [pid, setPid] = useState<number | null>(editing?.id ?? null);
  useEffect(() => {
    if (!editing) return;
    api.get(`/products/${editing.id}`).then((r) => { const p = r.data.product; setImages(r.data.images);
      setF({ nameBn: p.name_bn, nameEn: p.name_en ?? '', subcategoryId: p.subcategory_id, description: p.description ?? '', price: p.price, priceUnit: p.price_unit, origin: p.origin ?? '', weightInfo: p.weight_info ?? '', productType: p.product_type ?? '', status: p.status, stock: p.stock, lowStockThreshold: p.low_stock_threshold });
      setVariants(r.data.variants.map((v: any) => ({ id: v.id, nameBn: v.name_bn, extraFee: v.extra_fee }))); });
  }, [editing]);
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr('');
    const body = { ...f, subcategoryId: Number(f.subcategoryId), price: Number(f.price), stock: Number(f.stock), lowStockThreshold: Number(f.lowStockThreshold), variants, nameEn: f.nameEn || null, description: f.description || null, origin: f.origin || null, weightInfo: f.weightInfo || null, productType: f.productType || null };
    try { if (pid) { await api.put(`/products/${pid}`, body); onDone(); } else { const r = await api.post('/products', body); setPid(r.data.id); setErr('✔ পণ্য তৈরি হয়েছে — এখন ছবি যোগ করতে পারেন।'); } } catch (er) { setErr(errMsg(er)); }
  };
  const upload = async (file?: File) => { if (!file || !pid) return; const fd = new FormData(); fd.append('image', file); try { const r = await api.post(`/products/${pid}/images`, fd); setImages([...images, r.data]); } catch (er) { setErr(errMsg(er)); } };
  return (
    <form onSubmit={save} className="card space-y-4 p-5"><h2 className="text-xl">{editing || pid ? 'পণ্য সম্পাদনা' : 'নতুন পণ্য'}</h2>{err && (err.startsWith('✔') ? <p className="font-medium text-forest">{err}</p> : <ErrorBox message={err} />)}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="নাম (বাংলা)"><input className="input" required value={f.nameBn} onChange={s('nameBn')} /></Field><Field label="নাম (ইংরেজি, ঐচ্ছিক)"><input className="input" value={f.nameEn} onChange={s('nameEn')} /></Field>
        <Field label="সাবক্যাটাগরি"><select className="input" required value={f.subcategoryId} onChange={s('subcategoryId')}><option value="">নির্বাচন করুন</option>{cats.map((c) => <optgroup key={c.id} label={c.name_bn}>{c.subcategories.map((x: any) => <option key={x.id} value={x.id}>{x.name_bn}</option>)}</optgroup>)}</select></Field>
        <Field label="দাম (৳)"><input className="input" type="number" min="1" step="0.5" required value={f.price} onChange={s('price')} /></Field>
        <Field label="একক"><select className="input" value={f.priceUnit} onChange={s('priceUnit')}><option value="kg">কেজি</option><option value="piece">পিস</option><option value="dozen">ডজন</option></select></Field>
        <Field label="স্ট্যাটাস"><select className="input" value={f.status} onChange={s('status')}><option value="active">বিক্রয়ে আছে</option><option value="unavailable">অনুপলব্ধ</option></select></Field>
        <Field label="স্টক"><input className="input" type="number" min="0" step="0.5" value={f.stock} onChange={s('stock')} /></Field><Field label="লো-স্টক সতর্কতা সীমা"><input className="input" type="number" min="0" value={f.lowStockThreshold} onChange={s('lowStockThreshold')} /></Field>
        <Field label="উৎস"><input className="input" value={f.origin} onChange={s('origin')} /></Field><Field label="ওজন তথ্য"><input className="input" value={f.weightInfo} onChange={s('weightInfo')} /></Field><Field label="পণ্যের ধরন"><input className="input" value={f.productType} onChange={s('productType')} /></Field></div>
      <Field label="বিবরণ"><textarea className="input" rows={3} value={f.description} onChange={s('description')} /></Field>
      <fieldset><legend className="label">প্রসেসিং অপশন</legend>{variants.map((v, i) => <div key={i} className="mb-2 flex gap-2"><input className="input" placeholder="নাম" value={v.nameBn} onChange={(e) => setVariants(variants.map((x, j) => j === i ? { ...x, nameBn: e.target.value } : x))} /><input className="input w-28" type="number" min="0" placeholder="+৳" value={v.extraFee} onChange={(e) => setVariants(variants.map((x, j) => j === i ? { ...x, extraFee: Number(e.target.value) } : x))} /><button type="button" aria-label="সরান" className="text-red-700" onClick={() => setVariants(variants.filter((_, j) => j !== i))}><Trash2 /></button></div>)}<button type="button" className="btn-ghost" onClick={() => setVariants([...variants, { nameBn: '', extraFee: 0 }])}><Plus size={16} /> অপশন যোগ</button></fieldset>
      {pid && <div><span className="label">ছবি (JPG/PNG/WebP, সর্বোচ্চ ৩ MB)</span><div className="flex flex-wrap items-center gap-2">{images.map((im) => <div key={im.id} className="relative"><img src={im.url} alt="" className="h-20 w-24 rounded-lg object-cover" /><button type="button" aria-label="ছবি মুছুন" className="absolute -right-2 -top-2 rounded-full bg-white p-1 text-red-700 shadow" onClick={async () => { await api.delete(`/products/${pid}/images/${im.id}`); setImages(images.filter((x) => x.id !== im.id)); }}><Trash2 size={14} /></button></div>)}
        <label className="btn-ghost cursor-pointer"><ImagePlus size={18} /> ছবি যোগ<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} /></label></div></div>}
      <div className="flex gap-2"><button className="btn-primary">{pid ? 'সংরক্ষণ করুন' : 'পণ্য তৈরি করুন'}</button><button type="button" className="btn-ghost" onClick={onDone}>বন্ধ করুন</button></div></form>
  );
}

function Products() {
  const [cats, setCats] = useState<any[]>([]); const [d, setD] = useState<any>(null); const [page, setPage] = useState(1); const [q, setQ] = useState(''); const [form, setForm] = useState<any | 'new' | null>(null); const [err, setErr] = useState(''); const [low, setLow] = useState<any[]>([]);
  const load = useCallback(() => { api.get('/products/manage/list', { params: { page, q: q || undefined } }).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); api.get('/products/manage/low-stock').then((r) => setLow(r.data.items)); }, [page, q]);
  useEffect(() => { load(); }, [load]); useEffect(() => { api.get('/categories', { params: { all: 1 } }).then((r) => setCats(r.data.categories)); }, []);
  const quick = async (p: any, body: any) => { try { await api.patch(`/products/${p.id}/inventory`, body); load(); } catch (e) { setErr(errMsg(e)); } };
  if (form) return <ProductForm editing={form === 'new' ? null : form} cats={cats} onDone={() => { setForm(null); load(); }} />;
  return <div className="space-y-4">
    {low.length > 0 && <div role="alert" className="flex items-start gap-3 rounded-xl border border-gold bg-gold-soft p-4"><AlertTriangle className="shrink-0 text-gold-dark" /><div><p className="font-semibold">লো-স্টক সতর্কতা ({low.length.toLocaleString('bn-BD')})</p><p>{low.slice(0, 8).map((p) => `${p.name_bn} (${Number(p.quantity).toLocaleString('bn-BD')} ${UNIT[p.price_unit]})`).join(' · ')}</p></div></div>}
    {err && <ErrorBox message={err} />}
    <div className="flex flex-wrap gap-2"><input className="input max-w-xs" placeholder="পণ্য খুঁজুন" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="পণ্য খুঁজুন" /><button className="btn-primary" onClick={() => setForm('new')}><Plus size={18} /> নতুন পণ্য</button></div>
    {!d ? <Spinner /> : !d.items.length ? <Empty title="কোনো পণ্য নেই" /> : <div className="card overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead className="border-b border-forest/10 text-sm text-charcoal-soft"><tr><th className="p-3">পণ্য</th><th>দাম</th><th>স্টক</th><th>স্ট্যাটাস</th><th className="text-right p-3">অ্যাকশন</th></tr></thead><tbody>
      {d.items.map((p: any) => <tr key={p.id} className="border-b border-forest/5"><td className="p-3"><b>{p.name_bn}</b><br /><span className="text-xs text-charcoal-soft">{p.sku} · {p.subcategory_name}</span></td><td>{bdt(p.price)}/{UNIT[p.price_unit]}</td>
        <td><div className="flex items-center gap-1"><input aria-label="স্টক" className="input !min-h-[38px] w-24 !px-2 py-1" type="number" min="0" step="0.5" defaultValue={p.stock} onBlur={(e) => Number(e.target.value) !== p.stock && quick(p, { quantity: Number(e.target.value) })} />{p.low_stock ? <AlertTriangle size={16} className="text-gold-dark" aria-label="কম স্টক" /> : null}</div></td>
        <td><button className={`chip ${p.status === 'active' ? 'bg-forest-mist text-forest' : 'bg-charcoal/10'}`} onClick={() => quick(p, { status: p.status === 'active' ? 'unavailable' : 'active' })}>{p.status === 'active' ? 'বিক্রয়ে আছে' : 'অনুপলব্ধ'}</button></td>
        <td className="p-3 text-right"><button className="mr-2 text-forest" aria-label="সম্পাদনা" onClick={() => setForm(p)}><Pencil size={18} /></button><button className="text-red-700" aria-label="মুছুন" onClick={async () => { if (confirm(`“${p.name_bn}” মুছবেন?`)) { try { await api.delete(`/products/${p.id}`); load(); } catch (e) { setErr(errMsg(e)); } } }}><Trash2 size={18} /></button></td></tr>)}</tbody></table></div>}
    {d && <Pagination page={page} pages={d.pages} onChange={setPage} />}</div>;
}

function Orders() {
  const [status, setStatus] = useState(''); const [page, setPage] = useState(1); const [d, setD] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { api.get('/manage/orders', { params: { status: status || undefined, page } }).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, [status, page]);
  return <div className="space-y-4"><select className="input max-w-xs" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="স্ট্যাটাস ফিল্টার"><option value="">সব স্ট্যাটাস</option>{Object.entries(STATUS_BN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    {err ? <ErrorBox message={err} /> : !d ? <Spinner /> : !d.items.length ? <Empty title="কোনো অর্ডার নেই" /> : <><ul className="space-y-2">{d.items.map((o: any) => <li key={o.id}><Link to={`/orders/${o.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-4 hover:border-gold"><div><b>{o.order_number}</b><p className="text-sm text-charcoal-soft">{o.recipient_name ?? 'গ্রাহক'} · {o.area} · {dateTime(o.created_at)}</p></div><div className="text-right"><span className={`chip ${statusTone(o.status)}`}>{STATUS_BN[o.status]}</span><p className="font-semibold text-forest">{bdt(o.total)}</p></div></Link></li>)}</ul><Pagination page={page} pages={d.pages} onChange={setPage} /></>}</div>;
}

function Categories() {
  const [cats, setCats] = useState<any[]>([]); const [err, setErr] = useState(''); const [n, setN] = useState({ nameBn: '', slug: '' }); const [sub, setSub] = useState<Record<number, { nameBn: string; slug: string }>>({});
  const load = () => api.get('/categories', { params: { all: 1 } }).then((r) => setCats(r.data.categories)); useEffect(() => { load(); }, []);
  const run = async (f: () => Promise<any>) => { setErr(''); try { await f(); load(); } catch (e) { setErr(errMsg(e)); } };
  return <div className="space-y-4">{err && <ErrorBox message={err} />}
    <form className="card flex flex-wrap items-end gap-2 p-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post('/categories', { ...n, sortOrder: cats.length + 1 }); setN({ nameBn: '', slug: '' }); }); }}><Field label="নতুন ক্যাটাগরি (বাংলা)"><input className="input" required value={n.nameBn} onChange={(e) => setN({ ...n, nameBn: e.target.value })} /></Field><Field label="slug (ইংরেজি)"><input className="input" required pattern="[a-z0-9-]{2,80}" value={n.slug} onChange={(e) => setN({ ...n, slug: e.target.value })} /></Field><button className="btn-primary">যোগ করুন</button></form>
    {cats.map((c) => <section key={c.id} className="card p-4"><div className="flex items-center justify-between"><h3 className="text-lg">{c.name_bn} <span className="text-sm text-charcoal-soft">/{c.slug}</span></h3><div className="flex gap-3"><button className="text-forest" onClick={() => { const v = prompt('নতুন নাম', c.name_bn); if (v) run(() => api.put(`/categories/${c.id}`, { nameBn: v, nameEn: c.name_en, slug: c.slug, sortOrder: c.sort_order, isActive: !!c.is_active })); }}><Pencil size={18} aria-label="নাম বদলান" /></button><button className="text-red-700" onClick={() => confirm('মুছবেন?') && run(() => api.delete(`/categories/${c.id}`))}><Trash2 size={18} aria-label="মুছুন" /></button></div></div>
      <ul className="mt-2 flex flex-wrap gap-2">{c.subcategories.map((s: any) => <li key={s.id} className="chip bg-forest-mist text-forest">{s.name_bn}<button className="ml-2 text-red-700" aria-label={`${s.name_bn} মুছুন`} onClick={() => confirm('মুছবেন?') && run(() => api.delete(`/subcategories/${s.id}`))}>×</button></li>)}</ul>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const v = sub[c.id]; if (v?.nameBn && v?.slug) run(async () => { await api.post('/subcategories', { ...v, categoryId: c.id, sortOrder: c.subcategories.length + 1 }); setSub({ ...sub, [c.id]: { nameBn: '', slug: '' } }); }); }}><input className="input w-48" placeholder="সাবক্যাটাগরি" value={sub[c.id]?.nameBn ?? ''} onChange={(e) => setSub({ ...sub, [c.id]: { nameBn: e.target.value, slug: sub[c.id]?.slug ?? '' } })} /><input className="input w-40" placeholder="slug" value={sub[c.id]?.slug ?? ''} onChange={(e) => setSub({ ...sub, [c.id]: { nameBn: sub[c.id]?.nameBn ?? '', slug: e.target.value } })} /><button className="btn-ghost">যোগ</button></form></section>)}</div>;
}

export default function Manage() {
  const { user } = useAuth(); const [tab, setTab] = useState('products');
  const tabs = [['products', 'পণ্য ও স্টক'], ['orders', 'অর্ডার'], ...(user!.role === 'admin' ? [['categories', 'ক্যাটাগরি']] : [])];
  return <div className="mx-auto max-w-6xl px-4 py-8"><h1 className="text-3xl">{user!.role === 'admin' ? 'অ্যাডমিন প্যানেল' : 'বিক্রেতা প্যানেল'}</h1>
    <div role="tablist" className="mt-4 flex gap-1 overflow-x-auto border-b border-forest/10">{tabs.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-[46px] whitespace-nowrap px-4 font-medium ${tab === k ? 'border-b-2 border-forest text-forest' : 'text-charcoal-soft'}`}>{t}</button>)}</div>
    <div className="mt-6">{tab === 'products' && <Products />}{tab === 'orders' && <Orders />}{tab === 'categories' && <Categories />}</div></div>;
}
