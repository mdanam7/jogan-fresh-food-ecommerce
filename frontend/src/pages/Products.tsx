import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { Empty, ErrorBox, Pagination, Spinner } from '../components/ui';
import { api, errMsg } from '../lib/api';

const TITLES: Record<string, string> = { fish: 'মাছ', chicken: 'মুরগি', duck: 'হাঁস' };

export default function Products({ category, search }: { category?: string; search?: boolean }) {
  const [sp, setSp] = useSearchParams();
  const [cats, setCats] = useState<any[]>([]); const [facets, setFacets] = useState<{ origins: string[]; types: string[] }>({ origins: [], types: [] });
  const [data, setData] = useState<any>(null); const [err, setErr] = useState(''); const [loading, setLoading] = useState(true); const [showF, setShowF] = useState(false);
  const params = useMemo(() => Object.fromEntries(sp.entries()), [sp]);
  useEffect(() => { api.get('/categories').then((r) => setCats(r.data.categories)); api.get('/products/filters').then((r) => setFacets(r.data)); }, []);
  useEffect(() => {
    setLoading(true); setErr('');
    api.get('/products', { params: { ...params, ...(category ? { category } : {}), limit: 12 } }).then((r) => setData(r.data)).catch((e) => setErr(errMsg(e))).finally(() => setLoading(false));
  }, [params, category]);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };
  const cat = cats.find((c) => c.slug === (category ?? params.category));
  const title = search ? `“${params.q ?? ''}” এর ফলাফল` : category ? TITLES[category] : 'সব পণ্য';

  const filters = (
    <div className="space-y-5">
      {!category && <div><span className="label">ক্যাটাগরি</span><select className="input" value={params.category ?? ''} onChange={(e) => { const n = new URLSearchParams(sp); n.delete('subcategory'); n.delete('page'); if (e.target.value) n.set('category', e.target.value); else n.delete('category'); setSp(n); }}><option value="">সব</option>{cats.map((c) => <option key={c.id} value={c.slug}>{c.name_bn}</option>)}</select></div>}
      {cat && <div><span className="label">ধরন</span><div className="flex flex-wrap gap-2"><button className={`chip border ${!params.subcategory ? 'border-forest bg-forest text-white' : 'border-forest/30'}`} onClick={() => set('subcategory', '')}>সব</button>{cat.subcategories.map((s: any) => <button key={s.id} className={`chip border ${params.subcategory === String(s.id) ? 'border-forest bg-forest text-white' : 'border-forest/30'}`} onClick={() => set('subcategory', String(s.id))}>{s.name_bn}</button>)}</div></div>}
      <div><span className="label">দাম (৳)</span><div className="flex gap-2"><input className="input" inputMode="numeric" placeholder="সর্বনিম্ন" defaultValue={params.minPrice} onBlur={(e) => set('minPrice', e.target.value)} aria-label="সর্বনিম্ন দাম" /><input className="input" inputMode="numeric" placeholder="সর্বোচ্চ" defaultValue={params.maxPrice} onBlur={(e) => set('maxPrice', e.target.value)} aria-label="সর্বোচ্চ দাম" /></div></div>
      <div><span className="label">ন্যূনতম রেটিং</span><select className="input" value={params.minRating ?? ''} onChange={(e) => set('minRating', e.target.value)}><option value="">যেকোনো</option><option value="4">৪+ তারকা</option><option value="3">৩+ তারকা</option></select></div>
      <div><span className="label">এলাকা/উৎস</span><select className="input" value={params.origin ?? ''} onChange={(e) => set('origin', e.target.value)}><option value="">সব</option>{facets.origins.map((o) => <option key={o}>{o}</option>)}</select></div>
      <div><span className="label">পণ্যের ধরন</span><select className="input" value={params.type ?? ''} onChange={(e) => set('type', e.target.value)}><option value="">সব</option>{facets.types.map((o) => <option key={o}>{o}</option>)}</select></div>
      <label className="flex min-h-[44px] items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-forest" checked={params.availability === 'in_stock'} onChange={(e) => set('availability', e.target.checked ? 'in_stock' : '')} /> শুধু স্টকে থাকা পণ্য</label>
      <button className="btn-ghost w-full" onClick={() => setSp(search && params.q ? { q: params.q } : {})}>ফিল্টার মুছুন</button>
    </div>
  );
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl">{title}</h1>{data && <p className="text-charcoal-soft">{data.total.toLocaleString('bn-BD')}টি পণ্য</p>}</div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost lg:hidden" onClick={() => setShowF(!showF)}><SlidersHorizontal size={18} /> ফিল্টার</button>
          <select className="input w-auto" aria-label="সাজান" value={params.sort ?? 'popular'} onChange={(e) => set('sort', e.target.value)}>
            <option value="popular">সবচেয়ে জনপ্রিয়</option><option value="price_asc">দাম: কম থেকে বেশি</option><option value="price_desc">দাম: বেশি থেকে কম</option><option value="rating">সর্বোচ্চ রেটিং</option><option value="newest">নতুন এসেছে</option>
          </select>
        </div>
      </div>
      <div className="mt-6 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className={`${showF ? 'block' : 'hidden'} card h-fit p-5 lg:block`} aria-label="ফিল্টার">{filters}</aside>
        <section>
          {loading ? <Spinner /> : err ? <ErrorBox message={err} /> : !data?.items.length ? <Empty title="কোনো পণ্য পাওয়া যায়নি" hint="অন্য শব্দে খুঁজুন অথবা ফিল্টার কমিয়ে দেখুন।" /> : (
            <><div className="grid grid-cols-2 gap-4 xl:grid-cols-3">{data.items.map((p: any) => <ProductCard key={p.id} p={p} />)}</div>
              <Pagination page={data.page} pages={data.pages} onChange={(p) => set('page', String(p))} /></>
          )}
        </section>
      </div>
    </div>
  );
}
