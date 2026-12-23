import { Bell, Heart, Home, LayoutGrid, LogOut, Menu, MessageCircle, Search, ShoppingBasket, User as UserIcon, X } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useRealtime } from '../context/RealtimeContext';
import { api } from '../lib/api';

function SearchBox() {
  const nav = useNavigate(); const [q, setQ] = useState(''); const [sug, setSug] = useState<{ id: number; name_bn: string; name_en: string | null }[]>([]); const [open, setOpen] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!q.trim()) { setSug([]); return; }
    const t = setTimeout(() => api.get('/products/suggest', { params: { q } }).then((r) => setSug(r.data.items)).catch(() => setSug([])), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => { const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  const submit = (e: FormEvent) => { e.preventDefault(); if (q.trim()) { setOpen(false); nav(`/search?q=${encodeURIComponent(q.trim())}`); } };
  return (
    <form ref={box} onSubmit={submit} role="search" className="relative w-full">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-charcoal/40" size={20} />
      <input className="input pl-11" placeholder="মাছ, মুরগি বা হাঁস খুঁজুন… (rui, কাতলা)" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} aria-label="পণ্য খুঁজুন" />
      {open && sug.length > 0 && (
        <ul className="absolute z-50 mt-2 w-full overflow-hidden rounded-xl border border-forest/10 bg-white shadow-xl">
          {sug.map((s) => <li key={s.id}><Link to={`/products/${s.id}`} onClick={() => { setOpen(false); setQ(''); }} className="flex items-baseline justify-between px-4 py-3 hover:bg-forest-mist"><span>{s.name_bn}</span><span className="text-sm text-charcoal-soft">{s.name_en}</span></Link></li>)}
        </ul>
      )}
    </form>
  );
}

const Badge = ({ n }: { n: number }) => n > 0 ? <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-xs font-bold text-white">{n > 99 ? '৯৯+' : n.toLocaleString('bn-BD')}</span> : null;

export default function Layout() {
  const { user, logout } = useAuth(); const { cart } = useCart(); const { unreadMessages, unreadNotifications } = useRealtime();
  const [menu, setMenu] = useState(false); const loc = useLocation(); const nav = useNavigate();
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [loc.pathname]);
  const staff = user && user.role !== 'customer';
  const link = ({ isActive }: { isActive: boolean }) => `rounded-lg px-3 py-2 font-medium ${isActive ? 'text-forest bg-forest-mist' : 'text-charcoal hover:text-forest'}`;
  const iconBtn = 'relative grid h-11 w-11 place-items-center rounded-xl text-forest hover:bg-forest-mist';
  return (
    <div className="flex min-h-screen flex-col pb-16 lg:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-[60] focus:bg-white focus:p-3">মূল অংশে যান</a>
      <header className="sticky top-0 z-40 border-b border-forest/10 bg-ivory/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          <button className={`${iconBtn} lg:hidden`} onClick={() => setMenu(!menu)} aria-label="মেনু">{menu ? <X /> : <Menu />}</button>
          <Link to="/" className="flex items-baseline gap-2" aria-label="জোগান — হোম">
            <span className="font-bn text-3xl font-bold leading-none text-forest">জোগান</span><span className="hidden text-xs font-semibold tracking-wide text-gold-dark sm:inline">JOGAN</span>
          </Link>
          <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label="প্রধান মেনু">
            <NavLink to="/products" end className={link}>সব পণ্য</NavLink><NavLink to="/fish" className={link}>মাছ</NavLink><NavLink to="/chicken" className={link}>মুরগি</NavLink><NavLink to="/duck" className={link}>হাঁস</NavLink>
            {staff && <NavLink to="/manage" className={link}>ম্যানেজমেন্ট</NavLink>}
          </nav>
          <div className="hidden flex-1 md:block lg:max-w-md lg:flex-none xl:max-w-lg"><SearchBox /></div>
          <div className="ml-auto flex items-center gap-1">
            {user ? (<>
              {user.role === 'customer' && <Link to="/wishlist" className={`${iconBtn} hidden sm:grid`} aria-label="উইশলিস্ট"><Heart /></Link>}
              <Link to="/messages" className={iconBtn} aria-label="মেসেজ"><MessageCircle /><Badge n={unreadMessages} /></Link>
              <Link to="/dashboard?tab=notifications" className={`${iconBtn} hidden sm:grid`} aria-label="নোটিফিকেশন"><Bell /><Badge n={unreadNotifications} /></Link>
              {user.role === 'customer' && <Link to="/cart" className={iconBtn} aria-label="কার্ট"><ShoppingBasket /><Badge n={cart.count} /></Link>}
              <Link to="/dashboard" className={`${iconBtn} hidden sm:grid`} aria-label="আমার অ্যাকাউন্ট"><UserIcon /></Link>
              <button className={`${iconBtn} hidden sm:grid`} aria-label="লগআউট" onClick={async () => { await logout(); nav('/'); }}><LogOut /></button>
            </>) : (<>
              <Link to="/login" className="btn-ghost hidden sm:inline-flex">লগইন</Link><Link to="/register" className="btn-primary">রেজিস্ট্রেশন</Link>
            </>)}
          </div>
        </div>
        <div className="px-4 pb-3 md:hidden"><SearchBox /></div>
        {menu && (
          <nav className="border-t border-forest/10 bg-ivory px-4 py-3 lg:hidden" aria-label="মোবাইল মেনু">
            <div className="grid gap-1">
              {[['/products', 'সব পণ্য'], ['/fish', 'মাছ'], ['/chicken', 'মুরগি'], ['/duck', 'হাঁস']].map(([to, t]) => <NavLink key={to} to={to} className={link}>{t}</NavLink>)}
              {user?.role === 'customer' && <NavLink to="/wishlist" className={link}>উইশলিস্ট</NavLink>}
              {user && <NavLink to="/orders" className={link}>আমার অর্ডার</NavLink>}
              {staff && <NavLink to="/manage" className={link}>ম্যানেজমেন্ট</NavLink>}
              {user ? <button className="rounded-lg px-3 py-2 text-left font-medium text-red-700" onClick={async () => { await logout(); nav('/'); }}>লগআউট</button> : <NavLink to="/login" className={link}>লগইন</NavLink>}
            </div>
          </nav>
        )}
      </header>
      <main id="main" className="flex-1"><Outlet /></main>
      <footer className="mt-16 bg-forest-dark text-ivory/90">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 md:grid-cols-3">
          <div><p className="font-bn text-3xl font-bold text-white">জোগান</p><p className="mt-2 text-gold-soft">সতেজতার নিশ্চয়তা, মানের সাথে আপোষ নয়।</p></div>
          <div><p className="font-semibold text-white">কেনাকাটা</p><ul className="mt-2 space-y-1"><li><Link to="/fish">মাছ</Link></li><li><Link to="/chicken">মুরগি</Link></li><li><Link to="/duck">হাঁস</Link></li></ul></div>
          <div><p className="font-semibold text-white">আপনার অ্যাকাউন্ট</p><ul className="mt-2 space-y-1"><li><Link to="/orders">অর্ডার ও ট্র্যাকিং</Link></li><li><Link to="/messages">মেসেজ</Link></li><li><Link to="/dashboard">প্রোফাইল</Link></li></ul></div>
        </div>
        <p className="border-t border-white/10 py-4 text-center text-sm text-ivory/60">© {new Date().getFullYear().toLocaleString('bn-BD', { useGrouping: false })} জোগান (JOGAN)</p>
      </footer>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-forest/10 bg-white lg:hidden" aria-label="দ্রুত নেভিগেশন">
        {[{ to: '/', icon: Home, t: 'হোম' }, { to: '/products', icon: LayoutGrid, t: 'পণ্য' }, { to: user?.role === 'customer' || !user ? '/cart' : '/manage', icon: ShoppingBasket, t: user && user.role !== 'customer' ? 'ম্যানেজ' : 'কার্ট', badge: cart.count },
          { to: '/messages', icon: MessageCircle, t: 'মেসেজ', badge: unreadMessages }, { to: user ? '/dashboard' : '/login', icon: UserIcon, t: user ? 'আমি' : 'লগইন' }].map(({ to, icon: I, t, badge }) => (
          <NavLink key={t} to={to} end={to === '/'} className={({ isActive }) => `relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-xs font-medium ${isActive ? 'text-forest' : 'text-charcoal-soft'}`}><span className="relative"><I size={22} /><Badge n={badge ?? 0} /></span>{t}</NavLink>
        ))}
      </nav>
    </div>
  );
}
