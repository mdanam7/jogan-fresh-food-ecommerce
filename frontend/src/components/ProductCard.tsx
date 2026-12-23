import { Link } from 'react-router-dom';
import { bdt, UNIT } from '../lib/format';
import { ProductImage, Rating } from './ui';

export interface ProductCardData { id: number; name_bn: string; name_en?: string | null; price: number; price_unit: string; avg_rating: number; review_count: number; image: string | null; category_slug?: string; available: number | boolean; origin?: string | null }

export default function ProductCard({ p }: { p: ProductCardData }) {
  return (
    <Link to={`/products/${p.id}`} className="card group flex flex-col overflow-hidden transition-shadow hover:shadow-lg">
      <div className="relative aspect-[4/3] overflow-hidden">
        <ProductImage src={p.image} name={p.name_bn} category={p.category_slug} className="h-full w-full transition-transform duration-500 group-hover:scale-[1.03]" />
        {!p.available && <span className="chip absolute left-3 top-3 bg-charcoal/85 text-white">স্টক নেই</span>}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="text-lg leading-snug">{p.name_bn}</h3>
        {p.name_en && <p className="text-sm text-charcoal-soft">{p.name_en}{p.origin ? ` · ${p.origin}` : ''}</p>}
        <div className="mt-1"><Rating value={p.avg_rating} count={p.review_count} /></div>
        <p className="mt-auto pt-3 text-xl font-semibold text-forest">{bdt(p.price)} <span className="text-sm font-normal text-charcoal-soft">/ {UNIT[p.price_unit]}</span></p>
      </div>
    </Link>
  );
}
