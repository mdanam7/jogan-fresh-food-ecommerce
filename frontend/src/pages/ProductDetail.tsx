import { Heart, MessageCircle, Minus, Plus, ShoppingBasket } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { ErrorBox, ProductImage, Rating, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api, errMsg } from '../lib/api';
import { bdt, date, UNIT } from '../lib/format';

export default function ProductDetail() {
  const { id } = useParams(); const nav = useNavigate(); const { user } = useAuth(); const { add } = useCart();
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [img, setImg] = useState(0);
  const [variant, setVariant] = useState<number | null>(null); const [qty, setQty] = useState(1); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [wished, setWished] = useState(false); const [reviews, setReviews] = useState<any[]>([]); const [elig, setElig] = useState<any[]>([]);
  const [rate, setRate] = useState(5); const [comment, setComment] = useState('');

  const load = useCallback(() => {
    api.get(`/products/${id}`).then((r) => { setD(r.data); setVariant(r.data.variants[0]?.id ?? null); setQty(r.data.product.price_unit === 'piece' ? 1 : 1); }).catch((e) => setErr(errMsg(e)));
    api.get(`/products/${id}/reviews`).then((r) => setReviews(r.data.items));
    if (user) {
      api.get(`/products/${id}/review-eligibility`).then((r) => setElig(r.data.items)).catch(() => undefined);
      if (user.role === 'customer') api.get('/wishlist').then((r) => setWished(r.data.items.some((i: any) => String(i.id) === id)));
    }
  }, [id, user]);
  useEffect(() => { setD(null); setImg(0); load(); }, [load]);

  if (err) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorBox message={err} /></div>;
  if (!d) return <Spinner />;
  const p = d.product; const step = p.price_unit === 'piece' ? 1 : 0.5; const v = d.variants.find((x: any) => x.id === variant);
  const unitPrice = p.price + (v?.extra_fee ?? 0);
  const needLogin = () => { nav('/login', { state: { from: `/products/${id}` } }); };
  const addToCart = async (go = false) => {
    if (!user) return needLogin();
    if (user.role !== 'customer') return setMsg({ ok: false, t: 'শুধু গ্রাহক অ্যাকাউন্ট দিয়ে কেনা যায়' });
    try { await add(p.id, qty, variant); setMsg({ ok: true, t: 'কার্টে যোগ হয়েছে' }); if (go) nav('/cart'); } catch (e) { setMsg({ ok: false, t: errMsg(e) }); }
  };
  const toggleWish = async () => { if (!user) return needLogin(); await (wished ? api.delete(`/wishlist/${p.id}`) : api.post(`/wishlist/${p.id}`)); setWished(!wished); };
  const ask = async () => { if (!user) return needLogin(); try { const r = await api.post('/conversations', { kind: 'product', productId: p.id }); nav(`/messages?c=${r.data.id}`); } catch (e) { setMsg({ ok: false, t: errMsg(e) }); } };
  const submitReview = async (e: FormEvent) => { e.preventDefault(); try { await api.post(`/products/${p.id}/reviews`, { orderItemId: elig[0].order_item_id, rating: rate, comment }); setComment(''); load(); } catch (er) { setMsg({ ok: false, t: errMsg(er) }); } };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <nav className="mb-4 text-sm text-charcoal-soft"><Link to="/products" className="hover:text-forest">সব পণ্য</Link> / <Link to={`/${p.category_slug}`} className="hover:text-forest">{p.category_name}</Link> / {p.subcategory_name}</nav>
      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <div className="card overflow-hidden"><ProductImage src={d.images[img]?.url} name={p.name_bn} category={p.category_slug} className="aspect-[4/3] w-full" /></div>
          {d.images.length > 1 && <div className="mt-3 flex gap-2">{d.images.map((im: any, i: number) => <button key={im.id} onClick={() => setImg(i)} aria-label={`ছবি ${i + 1}`} className={`overflow-hidden rounded-lg border-2 ${i === img ? 'border-forest' : 'border-transparent'}`}><img src={im.url} alt="" loading="lazy" className="h-16 w-20 object-cover" /></button>)}</div>}
        </div>
        <div>
          <h1 className="text-3xl md:text-4xl">{p.name_bn}</h1>
          {p.name_en && <p className="text-charcoal-soft">{p.name_en}</p>}
          <div className="mt-2"><Rating value={p.avg_rating} count={p.review_count} size={18} /></div>
          <p className="mt-4 text-3xl font-semibold text-forest">{bdt(unitPrice)} <span className="text-base font-normal text-charcoal-soft">/ {UNIT[p.price_unit]}</span></p>
          <p className={`mt-1 font-medium ${p.available ? 'text-forest-soft' : 'text-red-700'}`}>{p.available ? `স্টকে আছে (${p.stock.toLocaleString('bn-BD')} ${UNIT[p.price_unit]})` : 'এখন স্টকে নেই'}</p>
          {d.variants.length > 0 && <fieldset className="mt-5"><legend className="label">প্রসেসিং অপশন</legend><div className="flex flex-wrap gap-2">{d.variants.map((x: any) => <button key={x.id} type="button" aria-pressed={variant === x.id} onClick={() => setVariant(x.id)} className={`min-h-[46px] rounded-xl border px-4 ${variant === x.id ? 'border-forest bg-forest text-white' : 'border-forest/30 bg-white'}`}>{x.name_bn}{x.extra_fee > 0 && <span className="ml-1 text-sm opacity-80">(+{bdt(x.extra_fee)})</span>}</button>)}</div></fieldset>}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-xl border border-charcoal/20 bg-white">
              <button className="grid h-[46px] w-12 place-items-center" aria-label="কমান" onClick={() => setQty(Math.max(step, qty - step))}><Minus size={18} /></button>
              <span className="min-w-16 text-center text-lg font-semibold" aria-live="polite">{qty.toLocaleString('bn-BD')} {UNIT[p.price_unit]}</span>
              <button className="grid h-[46px] w-12 place-items-center" aria-label="বাড়ান" onClick={() => setQty(Math.min(100, qty + step))}><Plus size={18} /></button>
            </div>
            <button className="btn-primary" disabled={!p.available} onClick={() => addToCart()}><ShoppingBasket size={18} /> কার্টে যোগ করুন</button>
            <button className="btn-gold" disabled={!p.available} onClick={() => addToCart(true)}>এখনই কিনুন</button>
          </div>
          {msg && <p role="status" className={`mt-3 font-medium ${msg.ok ? 'text-forest' : 'text-red-700'}`}>{msg.t}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {user?.role !== 'seller' && user?.role !== 'admin' && <><button className="btn-ghost" onClick={toggleWish} aria-pressed={wished}><Heart size={18} className={wished ? 'fill-red-500 text-red-500' : ''} /> {wished ? 'উইশলিস্টে আছে' : 'উইশলিস্টে রাখুন'}</button>
              <button className="btn-ghost" onClick={ask}><MessageCircle size={18} /> বিক্রেতাকে প্রশ্ন করুন</button></>}
          </div>
          <dl className="card mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 p-5">
            {[['পণ্য কোড', p.sku], ['উৎস', p.origin], ['ওজন', p.weight_info], ['ধরন', p.product_type], ['বিক্রেতা', p.shop_name ?? 'জোগান']].filter(([, x]) => x).map(([k, x]) => <><dt key={k} className="text-charcoal-soft">{k}</dt><dd key={k + 'v'} className="font-medium">{x}</dd></>)}
          </dl>
          {p.description && <p className="mt-5 text-charcoal-soft">{p.description}</p>}
        </div>
      </div>
      <section className="mt-14" aria-labelledby="rv"><h2 id="rv" className="text-2xl">গ্রাহকদের রিভিউ</h2>
        {elig.length > 0 && <form onSubmit={submitReview} className="card mt-4 max-w-xl space-y-3 p-5"><p className="font-semibold">আপনার অভিজ্ঞতা জানান (অর্ডার {elig[0].order_number})</p>
          <div className="flex gap-1" role="radiogroup" aria-label="রেটিং">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={rate === n} onClick={() => setRate(n)} className={`h-11 w-11 rounded-lg border text-lg ${rate >= n ? 'border-gold bg-gold-soft text-gold-dark' : 'border-charcoal/20'}`}>★</button>)}</div>
          <textarea className="input" rows={3} maxLength={1000} placeholder="মন্তব্য (ঐচ্ছিক)" value={comment} onChange={(e) => setComment(e.target.value)} /><button className="btn-primary">রিভিউ জমা দিন</button></form>}
        {!reviews.length ? <p className="mt-4 text-charcoal-soft">এখনও কোনো রিভিউ নেই। শুধু ডেলিভারি পাওয়া গ্রাহকরা রিভিউ দিতে পারেন।</p> : <ul className="mt-4 space-y-3">{reviews.map((r) => <li key={r.id} className="card p-4"><div className="flex items-center justify-between"><span className="font-semibold">{r.author}</span><span className="text-sm text-charcoal-soft">{date(r.created_at)}</span></div><Rating value={r.rating} />{r.comment && <p className="mt-1">{r.comment}</p>}</li>)}</ul>}
      </section>
      {d.related.length > 0 && <section className="mt-14"><h2 className="text-2xl">আরও দেখুন</h2><div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">{d.related.map((r: any) => <ProductCard key={r.id} p={r} />)}</div></section>}
    </div>
  );
}
