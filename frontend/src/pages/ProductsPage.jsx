import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Loader2, PackageSearch } from 'lucide-react';
import { getProducts } from '../services/productService';
import ProductCard from '../components/customer/ProductCard';

const ProductsPage = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [category, setCategory] = useState('');

  // The catalogue is small, so fetch it once and filter on the phone
  const { data, isLoading, error } = useQuery({
    queryKey: ['catalogue'],
    queryFn: () => getProducts({ limit: 100 }),
  });

  const products = data?.products || [];
  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))].sort(), [products]);

  const q = searchTerm.trim().toLowerCase();
  const shown = products
    .filter((p) => !category || p.category === category)
    .filter((p) => !q || [p.name, p.brand, p.category].some((v) => String(v || '').toLowerCase().includes(q)))
    .sort((a, b) => a.price - b.price);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-3 md:block">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Products</h1>
        <p className="text-sm text-slate-500">{products.length} items available in store</p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          placeholder="Search products"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
      </div>

      {categories.length > 0 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {['', ...categories].map((c) => (
            <button
              key={c || 'all'}
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                category === c
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {c || 'All'}
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
        </div>
      ) : error ? (
        <div className="card p-6 text-center text-sm text-red-600">Could not load products. Please try again.</div>
      ) : shown.length === 0 ? (
        <div className="card px-6 py-12 text-center">
          <PackageSearch className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-800">No products found</p>
          <button
            className="mt-2 text-sm font-medium text-brand-700 hover:underline"
            onClick={() => {
              setSearchTerm('');
              setCategory('');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        // On a phone the grid scrolls inside its own area so the page stays one screen tall
        <div className="grid max-h-[calc(100dvh-330px)] grid-cols-2 gap-3 overflow-y-auto pb-1 md:max-h-none md:grid-cols-3 lg:grid-cols-4">
          {shown.map((product) => (
            <ProductCard key={product._id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
};

export default ProductsPage;
