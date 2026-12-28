import React from 'react';
import { Outlet } from 'react-router-dom';
import { Package } from 'lucide-react';

/**
 * Layout for sign-in pages: brand mark above a single card, no scrolling on a phone.
 */
const AuthLayout = () => {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-smartbag-pattern px-4 py-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
          <Package className="h-6 w-6" />
        </span>
        <div className="leading-tight">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Smart E-Bag</h1>
          <p className="text-xs font-medium text-slate-500">Shop. Walk out. Done.</p>
        </div>
      </div>

      <div className="w-full max-w-sm">
        <Outlet />
      </div>

      <p className="mt-5 text-center text-[11px] text-slate-400">
        &copy; {new Date().getFullYear()} Smart E-Bag &middot; Cashierless shopping
      </p>
    </div>
  );
};

export default AuthLayout;
