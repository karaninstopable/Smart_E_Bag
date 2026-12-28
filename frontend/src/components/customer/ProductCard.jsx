import React from 'react';
import { Package } from 'lucide-react';
import { inr } from '../../utils/format';

/**
 * Compact catalogue tile. Items are added to the bag by the RFID reader,
 * so there is no "add to cart" button here.
 */
const ProductCard = ({ product }) => {
  const image = product.images?.[0]?.url;
  const low = (product.stock ?? 0) > 0 && product.stock < 5;
  const out = (product.stock ?? 0) <= 0;

  return (
    <div className="card flex flex-col p-3">
      <div className="mb-2 flex h-[72px] items-center justify-center overflow-hidden rounded-xl bg-slate-100">
        {image ? (
          <img src={image} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <Package className="h-7 w-7 text-slate-300" />
        )}
      </div>

      <p className="truncate text-[11px] font-medium uppercase tracking-wide text-slate-400">{product.category}</p>
      <h3 className="line-clamp-1 text-sm font-semibold text-slate-900">{product.name}</h3>

      <div className="mt-1.5 flex items-end justify-between">
        <div className="flex items-baseline gap-1.5">
          <span className="text-base font-semibold text-slate-900">{inr(product.price).replace('.00', '')}</span>
          {product.compareAtPrice > product.price && (
            <span className="text-xs text-slate-400 line-through">{inr(product.compareAtPrice).replace('.00', '')}</span>
          )}
        </div>
        <span className={`text-[11px] font-medium ${out ? 'text-red-600' : low ? 'text-amber-600' : 'text-emerald-600'}`}>
          {out ? 'Out of stock' : low ? 'Few left' : 'In stock'}
        </span>
      </div>
    </div>
  );
};

export default ProductCard;
