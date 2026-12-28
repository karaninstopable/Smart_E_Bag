import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ScanLine, Wallet, ShoppingBag, Receipt, Store, ChevronRight, Plus, QrCode, Package, CreditCard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { walletService } from '../services/walletService';
import { inr, firstName, greeting } from '../utils/format';

const shortcuts = [
  { to: '/products', label: 'Products', icon: Store },
  { to: '/bag', label: 'My bag', icon: ShoppingBag },
  { to: '/orders', label: 'Orders', icon: Receipt },
];

const steps = [
  { icon: Package, title: 'Clip on', text: 'Attach the device to your bag' },
  { icon: QrCode, title: 'Scan the QR', text: 'Your wallet connects instantly' },
  { icon: CreditCard, title: 'Shop and pay', text: 'Items are added as you drop them in' },
];

/**
 * Customer home: wallet balance, one clear action (scan the bag), shortcuts.
 */
const HomePage = () => {
  const { user } = useAuth() || {};
  const [balance, setBalance] = useState(null);

  useEffect(() => {
    if (user?.role !== 'customer') return;
    walletService
      .getWallet()
      .then((w) => setBalance(w?.balance ?? null))
      .catch(() => {});
  }, [user?.role]);

  // Shop owners have a single dashboard instead of the customer home
  if (user?.role === 'admin' || user?.role === 'employee') return <Navigate to="/inventory" replace />;

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div>
        <p className="text-sm text-slate-500">{greeting()}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {/^(customer|there)$/i.test(firstName(user?.name)) ? 'Welcome back' : firstName(user?.name)}
        </h1>
      </div>

      {/* Wallet */}
      <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-5 text-white shadow-card">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand-500/20" />
        <div className="relative flex items-start justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Wallet balance</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
              {balance === null ? <span className="inline-block h-9 w-40 animate-pulse rounded bg-white/10" /> : inr(balance)}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
            <Wallet className="h-5 w-5 text-brand-300" />
          </span>
        </div>
        <Link
          to="/wallet"
          className="relative mt-4 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3.5 py-2 text-sm font-medium text-white hover:bg-white/20"
        >
          <Plus className="h-4 w-4" />
          Add money
        </Link>
      </div>

      {/* Primary action */}
      <Link
        to="/scan"
        className="flex items-center justify-between rounded-2xl bg-brand-600 px-5 py-4 text-white shadow-card transition-colors hover:bg-brand-700"
      >
        <div>
          <p className="text-base font-semibold">Scan your bag</p>
          <p className="mt-0.5 text-sm text-brand-100">Point the camera at the QR on the device</p>
        </div>
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
          <ScanLine className="h-6 w-6" />
        </span>
      </Link>

      {/* Shortcuts */}
      <div className="grid grid-cols-3 gap-3">
        {shortcuts.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="card flex flex-col items-center gap-2 px-2 py-4 text-center transition-colors hover:bg-slate-50">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Icon className="h-5 w-5" />
            </span>
            <span className="text-sm font-medium text-slate-700">{label}</span>
          </Link>
        ))}
      </div>

      {/* How it works */}
      <div className="card p-4">
        <p className="label-xs mb-3">How it works</p>
        <ol className="space-y-3">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">
                  {i + 1}. {title}
                </p>
                <p className="truncate text-xs text-slate-500">{text}</p>
              </div>
              {i === 0 && <ChevronRight className="h-4 w-4 text-slate-300" />}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};

export default HomePage;
