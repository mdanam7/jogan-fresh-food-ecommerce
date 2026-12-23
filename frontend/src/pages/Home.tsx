import { ArrowRight, ShieldCheck, Snowflake, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProductCard, { ProductCardData } from '../components/ProductCard';
import { api } from '../lib/api';
import { bdt, UNIT } from '../lib/format';

export default function Home() {
  const [items, setItems] = useState<ProductCardData[]>([]);
  useEffect(() => { api.get('/products', { params: { sort: 'popular', limit: 8, availability: 'in_stock' } }).then((r) => setItems(r.data.items)).catch(() => undefined); }, []);
  const cats = [{ to: '/fish', t: 'মাছ', d: 'নদী, সাগর ও চাষের মাছ, চিংড়ি ও সামুদ্রিক খাবার' }, { to: '/chicken', t: 'মুরগি', d: 'দেশি, সোনালি, ব্রয়লার, কক ও আরও' }, { to: '/duck', t: 'হাঁস', d: 'দেশি, চাইনিজ, পেকিন, মাসকোভি ও আরও' }];
  return (
    <>
      <section className="bg-forest text-ivory">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-[1.3fr_1fr] md:py-20">
          <div className="self-center">
            <h1 className="font-bn text-4xl font-bold !text-white md:text-6xl">সতেজতার নিশ্চয়তা,<br />মানের সাথে আপোষ নয়।</h1>
            <p className="mt-5 max-w-xl text-lg text-ivory/85">নদীর মাছ থেকে দেশি মুরগি ও হাঁস — বাছাই করা, পরিষ্কার করা এবং সময়মতো আপনার দরজায় পৌঁছে দেওয়া হয়।</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link to="/products" className="btn-gold">কেনাকাটা শুরু করুন <ArrowRight size={18} /></Link><Link to="/fish" className="btn border border-white/40 text-white hover:bg-white/10">মাছ দেখুন</Link></div>
          </div>
          <aside className="rounded-2xl bg-ivory p-5 text-charcoal" aria-label="আজকের জনপ্রিয় পণ্য">
            <p className="font-bn text-xl font-semibold text-forest">সবচেয়ে বেশি কেনা হচ্ছে</p>
            <ul className="mt-3 divide-y divide-forest/10">
              {items.slice(0, 5).map((p) => <li key={p.id}><Link to={`/products/${p.id}`} className="flex items-baseline justify-between py-3 hover:text-forest"><span className="font-medium">{p.name_bn}</span><span className="text-forest">{bdt(p.price)}<span className="text-sm text-charcoal-soft"> / {UNIT[p.price_unit]}</span></span></Link></li>)}
              {!items.length && <li className="py-6 text-charcoal-soft">পণ্য লোড হচ্ছে…</li>}
            </ul>
          </aside>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 pt-14">
        <h2 className="text-3xl">কী খুঁজছেন?</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {cats.map((c) => <Link key={c.to} to={c.to} className="card group p-6 transition-colors hover:border-gold"><h3 className="text-2xl">{c.t}</h3><p className="mt-1 text-charcoal-soft">{c.d}</p><span className="mt-4 inline-flex items-center gap-1 font-semibold text-forest group-hover:gap-2">দেখুন <ArrowRight size={16} /></span></Link>)}
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 pt-14">
        <div className="flex items-end justify-between"><h2 className="text-3xl">জনপ্রিয় পণ্য</h2><Link to="/products" className="font-semibold text-forest">সব দেখুন</Link></div>
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">{items.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      </section>
      <section className="mx-auto mt-14 grid max-w-7xl gap-4 px-4 md:grid-cols-3">
        {[[Snowflake, 'সতেজ ও হিমায়িত নয়', 'প্রতিদিনের সংগ্রহ থেকে বাছাই করা পণ্য।'], [ShieldCheck, 'হাইজেনিক প্রসেসিং', 'পরিষ্কার, কাটা বা ফিলে — আপনার পছন্দমতো।'], [Truck, 'নির্ধারিত সময়ে ডেলিভারি', 'এলাকা অনুযায়ী আনুমানিক সময় দেখে নিন।']].map(([I, t, d]: any) => (
          <div key={t} className="card flex gap-4 p-5"><I className="mt-1 shrink-0 text-gold-dark" /><div><h3 className="text-lg">{t}</h3><p className="text-charcoal-soft">{d}</p></div></div>
        ))}
      </section>
    </>
  );
}
