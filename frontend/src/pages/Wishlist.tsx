import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, ProductImage, Spinner } from '../components/ui';
import { useCart } from '../context/CartContext';
import { api, errMsg } from '../lib/api';
import { bdt, UNIT } from '../lib/format';

export default function Wishlist() {
  const [items, setItems] = useState<any[] | null>(null); const { add } = useCart(); const [msg, setMsg] = useState('');
  const load = () => api.get('/wishlist').then((r) => setItems(r.data.items)); useEffect(() => { load(); }, []);
  if (!items) return <Spinner />;
  return <div className="mx-auto max-w-4xl px-4 py-8"><h1 className="text-3xl">উইশলিস্ট</h1>{msg && <p role="status" className="mt-2 font-medium">{msg}</p>}
    {!items.length ? <Empty title="উইশলিস্ট খালি" hint="পণ্যের পাতায় “উইশলিস্টে রাখুন” চাপুন।" action={<Link to="/products" className="btn-primary">পণ্য দেখুন</Link>} /> :
      <ul className="mt-6 space-y-3">{items.map((p) => <li key={p.id} className="card flex items-center gap-4 p-4"><Link to={`/products/${p.id}`} className="h-20 w-24 shrink-0 overflow-hidden rounded-lg"><ProductImage src={p.image} name={p.name_bn} className="h-full w-full" /></Link>
        <div className="flex-1"><Link to={`/products/${p.id}`} className="text-lg font-semibold">{p.name_bn}</Link><p className="text-forest">{bdt(p.price)} / {UNIT[p.price_unit]}</p>{!p.available && <p className="text-sm text-red-700">স্টকে নেই</p>}</div>
        <button className="btn-primary" disabled={!p.available} onClick={async () => { try { await add(p.id, p.price_unit === 'piece' ? 1 : 1); setMsg(`${p.name_bn} কার্টে যোগ হয়েছে`); } catch (e) { setMsg(errMsg(e)); } }}>কার্টে নিন</button>
        <button aria-label="সরান" className="text-red-700" onClick={async () => { await api.delete(`/wishlist/${p.id}`); load(); }}><Trash2 /></button></li>)}</ul>}</div>;
}
