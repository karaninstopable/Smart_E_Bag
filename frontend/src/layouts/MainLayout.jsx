import React from 'react';
import { Outlet, Link, NavLink, useNavigate } from 'react-router-dom';
import { Package, LogOut, Home, ShoppingBag, ScanLine, Wallet, Receipt, MonitorSmartphone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { initials } from '../utils/format';

const desktopLink = ({ isActive }) =>
  `text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
  }`;

const tabLink = ({ isActive }) =>
  `flex flex-1 flex-col items-center justify-center gap-0.5 pt-2 pb-1 text-[10px] font-medium transition-colors ${
    isActive ? 'text-brand-600' : 'text-slate-500'
  }`;

/**
 * Layout for signed-in pages: a slim top bar and, for customers on phones,
 * a bottom tab bar with a central Scan button.
 */
const MainLayout = () => {
  const authContext = useAuth() || {};
  const { user = null, logout = () => {}, isAuthenticated = false } = authContext;
  const navigate = useNavigate();

  const isOwner = user?.role === 'admin' || user?.role === 'employee';
  const isCustomer = user?.role === 'customer';

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-hidden">
      {/* Top bar */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
                <Package className="h-[18px] w-[18px]" />
              </span>
              <span className="text-[15px] font-semibold tracking-tight text-slate-900">Smart E-Bag</span>
            </Link>

            {isAuthenticated && isCustomer && (
              <nav className="hidden items-center gap-1 md:flex">
                <NavLink to="/" end className={desktopLink}>Home</NavLink>
                <NavLink to="/products" className={desktopLink}>Products</NavLink>
                <NavLink to="/scan" className={desktopLink}>Scan bag</NavLink>
                <NavLink to="/bag" className={desktopLink}>My bag</NavLink>
                <NavLink to="/wallet" className={desktopLink}>Wallet</NavLink>
                <NavLink to="/orders" className={desktopLink}>Orders</NavLink>
                {import.meta.env.DEV && (
                  <a
                    href="/device-sim"
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <MonitorSmartphone className="h-3.5 w-3.5" />
                    Bag screen (demo)
                  </a>
                )}
              </nav>
            )}

            {isAuthenticated && isOwner && (
              <nav className="hidden md:flex">
                <NavLink to="/inventory" className={desktopLink}>Shop dashboard</NavLink>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-[11px] font-semibold text-white">
                    {initials(user?.name)}
                  </span>
                  <span className="hidden text-sm font-medium text-slate-700 sm:block">
                    {user?.name?.replace(/\(.*?\)/g, '').trim() || 'Account'}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 sm:hidden">
                    {isOwner ? 'Owner' : 'Shopper'}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                  title="Log out"
                  aria-label="Log out"
                >
                  <LogOut className="h-[18px] w-[18px]" />
                </button>
              </>
            ) : (
              <Link to="/login" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                Log in
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 pt-4 sm:px-6 md:pb-8 md:pt-6">
        <Outlet />
      </main>

      {/* Phone tab bar (customers) */}
      {isAuthenticated && isCustomer && (
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-md items-end">
            <NavLink to="/" end className={tabLink}>
              <Home className="h-5 w-5" />
              Home
            </NavLink>
            <NavLink to="/bag" className={tabLink}>
              <ShoppingBag className="h-5 w-5" />
              My bag
            </NavLink>
            <NavLink to="/scan" className="flex flex-1 flex-col items-center justify-center gap-0.5 pb-1 text-[10px] font-medium text-brand-700">
              <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg ring-4 ring-white">
                <ScanLine className="h-6 w-6" />
              </span>
              Scan
            </NavLink>
            <NavLink to="/wallet" className={tabLink}>
              <Wallet className="h-5 w-5" />
              Wallet
            </NavLink>
            <NavLink to="/orders" className={tabLink}>
              <Receipt className="h-5 w-5" />
              Orders
            </NavLink>
          </div>
        </nav>
      )}
    </div>
  );
};

export default MainLayout;
