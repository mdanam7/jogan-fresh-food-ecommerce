import { Bird, Drumstick, Fish, Loader2, Star, ChevronLeft, ChevronRight, AlertCircle, PackageOpen } from 'lucide-react';
import { ReactNode, useState } from 'react';

export const Spinner = ({ label = 'লোড হচ্ছে…' }: { label?: string }) => (
  <div role="status" className="flex items-center justify-center gap-3 py-16 text-forest"><Loader2 className="animate-spin" /> <span>{label}</span></div>
);
export const ErrorBox = ({ message, retry }: { message: string; retry?: () => void }) => (
  <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800"><AlertCircle className="mt-0.5 shrink-0" /><div className="flex-1">{message}{retry && <button onClick={retry} className="ml-3 font-semibold underline">আবার চেষ্টা করুন</button>}</div></div>
);
export const Empty = ({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 py-16 text-center"><PackageOpen className="h-12 w-12 text-gold" /><h3 className="text-xl">{title}</h3>{hint && <p className="max-w-md text-charcoal-soft">{hint}</p>}{action && <div className="mt-3">{action}</div>}</div>
);

export function Rating({ value, count, size = 16 }: { value: number; count?: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm" aria-label={`রেটিং ${value}/৫`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} className={i <= Math.round(value) ? 'fill-gold text-gold' : 'text-charcoal/20'} />)}
      {count !== undefined && <span className="text-charcoal-soft">({count.toLocaleString('bn-BD')})</span>}
    </span>
  );
}

const TONE: Record<string, string> = { fish: 'from-[#DCE9E3] to-[#BFD6CB]', chicken: 'from-[#F1E3C6] to-[#E2CB9B]', duck: 'from-[#E4E1D2] to-[#CFC9AE]' };
export function ProductImage({ src, name, category, className = '' }: { src?: string | null; name: string; category?: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) return <img src={src} alt={name} loading="lazy" decoding="async" onError={() => setBroken(true)} className={`object-cover ${className}`} />;
  const Icon = category === 'chicken' ? Drumstick : category === 'duck' ? Bird : Fish;
  return (
    <div role="img" aria-label={name} className={`flex flex-col items-center justify-center gap-1 bg-gradient-to-br ${TONE[category ?? 'fish'] ?? TONE.fish} text-forest ${className}`}>
      <Icon className="h-1/3 w-1/3 opacity-70" strokeWidth={1.4} /><span className="font-bn text-sm opacity-70">{name}</span>
    </div>
  );
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="পৃষ্ঠা" className="mt-8 flex items-center justify-center gap-3">
      <button className="btn-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={18} /> আগের</button>
      <span className="text-charcoal-soft">{page.toLocaleString('bn-BD')} / {pages.toLocaleString('bn-BD')}</span>
      <button className="btn-ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>পরের <ChevronRight size={18} /></button>
    </nav>
  );
}

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}{error && <span role="alert" className="mt-1 block text-sm text-red-700">{error}</span>}</label>;
}
