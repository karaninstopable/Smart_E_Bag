import React, { useState, useEffect } from 'react';
import { Wallet, ArrowUpRight, ArrowDownLeft, RefreshCw, Loader2, ShieldCheck, ChevronDown, ChevronUp, Receipt, CreditCard } from 'lucide-react';
import toast from 'react-hot-toast';
import { walletService } from '../services/walletService';
import { useAuth } from '../context/AuthContext';
import { loadRazorpay, testModePrefill } from '../utils/loadRazorpay';
import { inr, shortDate } from '../utils/format';

const PRESETS = [100, 200, 500, 1000];
const PREVIEW_COUNT = 4;

// Short, readable line for each ledger entry
const describe = (tx) => {
  const online = tx.paymentMethod === 'razorpay';
  if (tx.type === 'topup') {
    if (/welcome/i.test(tx.description || '')) return 'Welcome bonus';
    return online ? 'Added via Razorpay' : 'Money added';
  }
  if (tx.type === 'refund') return 'Refund';
  return online ? 'Bag paid online (Razorpay)' : 'Bag payment from wallet';
};

const WalletPage = () => {
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [topUpAmount, setTopUpAmount] = useState('');
  const [paying, setPaying] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { user } = useAuth() || {};

  const fetchWalletData = async () => {
    try {
      setLoading(true);
      const [walletData, txData] = await Promise.all([walletService.getWallet(), walletService.getTransactions()]);
      setWallet(walletData);
      // Pending payments that never completed are not real activity
      setTransactions((txData || []).filter((t) => t.status !== 'pending'));
    } catch (err) {
      toast.error('Could not load your wallet');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWalletData();
  }, []);

  const addMoney = async (val) => {
    const amount = Number(val || topUpAmount);
    if (!amount || amount < 10) {
      toast.error('Enter an amount of at least ₹10');
      return;
    }
    setPaying(true);
    try {
      if (!(await loadRazorpay())) throw new Error('Could not load the payment window. Check your internet connection.');
      const order = await walletService.createTopUpOrder(amount);

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: 'Smart E-Bag',
        description: 'Add money to wallet',
        prefill: {
          name: user?.name,
          contact: user?.phone,
          email: user?.email?.startsWith('phone_') ? '' : user?.email,
          ...testModePrefill(order.keyId),
        },
        theme: { color: '#0f766e' },
        // Payment finished in the popup: the SERVER verifies it before crediting the wallet
        handler: async (response) => {
          try {
            const res = await walletService.verifyTopUp(response);
            toast.success(res?.credited === false ? 'Payment already processed' : `${inr(amount)} added to your wallet`);
            setTopUpAmount('');
            fetchWalletData();
          } catch (err) {
            toast.error(err.message || 'Could not confirm the payment');
          } finally {
            setPaying(false);
          }
        },
        modal: { ondismiss: () => setPaying(false) },
      });
      rzp.on('payment.failed', (r) => {
        toast.error(r?.error?.description || 'Payment failed');
        setPaying(false);
      });
      rzp.open();
    } catch (err) {
      toast.error(err.message || 'Could not start the payment');
      setPaying(false);
    }
  };

  if (loading && !wallet) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
      </div>
    );
  }

  const visible = showAll ? transactions : transactions.slice(0, PREVIEW_COUNT);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      {/* Balance */}
      <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-5 text-white shadow-card">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand-500/20" />
        <div className="relative flex items-start justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Wallet balance</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">{inr(wallet?.balance)}</p>
          </div>
          <button
            onClick={fetchWalletData}
            className="rounded-lg bg-white/10 p-2 text-slate-200 hover:bg-white/20"
            aria-label="Refresh balance"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <p className="relative mt-3 flex items-center gap-1.5 text-xs text-slate-400">
          <Wallet className="h-3.5 w-3.5" />
          Used for payments at your bag
        </p>
      </div>

      {/* Add money */}
      <div className="card p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Add money</h2>
          <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
            Secured by Razorpay
          </span>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              onClick={() => addMoney(p)}
              disabled={paying}
              className="rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:border-brand-400 hover:bg-brand-50 disabled:opacity-50"
            >
              ₹{p}
            </button>
          ))}
        </div>

        <div className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-semibold text-slate-400">₹</span>
            <input
              type="number"
              inputMode="numeric"
              min="10"
              placeholder="Other amount"
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-8 pr-3 text-sm font-medium outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <button onClick={() => addMoney()} disabled={!topUpAmount || paying} className="btn-primary px-5">
            {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}
          </button>
        </div>
      </div>

      {/* Activity */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="text-base font-semibold text-slate-900">Recent activity</h2>
          {transactions.length > 0 && <span className="text-xs text-slate-500">{transactions.length} total</span>}
        </div>

        {transactions.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <Receipt className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">No activity yet</p>
            <p className="text-xs text-slate-500">Add money or shop with your bag to see it here.</p>
          </div>
        ) : (
          <>
            <ul className={`mt-2 divide-y divide-slate-100 ${showAll ? 'max-h-[42dvh] overflow-y-auto' : ''}`}>
              {visible.map((tx) => {
                const credit = tx.type === 'topup' || tx.type === 'refund';
                const online = tx.type === 'purchase' && tx.paymentMethod === 'razorpay'; // wallet not touched
                return (
                  <li key={tx._id} className="flex items-center gap-3 px-4 py-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${credit ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-600'}`}>
                      {online ? <CreditCard className="h-4 w-4" /> : credit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{describe(tx)}</p>
                      <p className="text-xs text-slate-500">{shortDate(tx.createdAt)}</p>
                    </div>
                    <p className={`text-sm font-semibold ${credit ? 'text-emerald-600' : online ? 'text-slate-400' : 'text-slate-900'}`}>
                      {online ? '' : credit ? '+' : '-'}
                      {inr(tx.amount)}
                    </p>
                  </li>
                );
              })}
            </ul>
            {transactions.length > PREVIEW_COUNT && (
              <button
                onClick={() => setShowAll((v) => !v)}
                className="flex w-full items-center justify-center gap-1 border-t border-slate-100 py-3 text-sm font-medium text-brand-700 hover:bg-slate-50"
              >
                {showAll ? (
                  <>Show less <ChevronUp className="h-4 w-4" /></>
                ) : (
                  <>Show all <ChevronDown className="h-4 w-4" /></>
                )}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default WalletPage;
