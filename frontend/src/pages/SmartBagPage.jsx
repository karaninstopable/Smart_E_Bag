import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { connectSocket, getSocket } from '../services/socketClient';
import { ShoppingBag, Loader2, CheckCircle2, Wallet, CreditCard, Package, ScanLine, Pencil, Wrench, Download, Receipt } from 'lucide-react';
import { inr } from '../utils/format';
import apiClient from '../services/apiClient';
import { checkoutService } from '../services/checkoutService';
import toast from 'react-hot-toast';
import { loadRazorpay, testModePrefill } from '../utils/loadRazorpay';

const SmartBagPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(false);
  const [bagIdToLink, setBagIdToLink] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [budgetLimit, setBudgetLimit] = useState(5000);
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [balance, setBalance] = useState(null);
  const [catalog, setCatalog] = useState([]);

  // Restore the live session (e.g. right after scanning the bag's QR).
  useEffect(() => {
    let cancelled = false;
    apiClient
      .get('/rfid/active-session')
      .then((res) => {
        const data = res?.data;
        if (!cancelled && data?.session) {
          setSession(data.session);
          setBalance(data.totals?.balance ?? null);
        }
      })
      .catch(() => {})
      .finally(() => !cancelled && setInitialLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  // Products for the demo scan buttons
  useEffect(() => {
    apiClient
      .get('/products', { params: { limit: 100 } })
      .then((res) => setCatalog(res?.data?.products || []))
      .catch(() => {});
  }, []);

  // Setup Socket listener
  useEffect(() => {
    const socket = connectSocket();

    if (session && session._id) {
      socket.emit('session:join', session._id);

      const handleCartUpdate = (data) => {
        console.log('Live cart update:', data);
        toast.success(`Item ${data.action}: ${data.product.name}`, { id: 'cart-item' });
        if (data.totals?.balance !== undefined) setBalance(data.totals.balance);
        setSession((prev) => ({
          ...prev,
          items: data.session.items,
          totalAmount: data.session.totalAmount
        }));
      };

      // The bag refused an item because the wallet cannot cover it
      const handleBalanceLow = (data) => {
        const msg = `Insufficient wallet balance for ${data.product?.name || 'this item'}. Add ₹${Number(data.needed).toFixed(2)} to continue.`;
        toast.error(msg, { id: 'scan-error', duration: 6000 });
        speakText('Insufficient wallet balance');
      };

      const handleCheckoutSuccess = (data) => {
        toast.success('Autonomous checkout successful!');
        setCompletedOrder(data);
      };

      // Session finished elsewhere (idle timeout, bag reset, log off): leave this bag.
      // After a checkout the receipt stays up until the shopper dismisses it.
      const handleSessionEnded = (data) => {
        if (data.reason === 'checkout_complete') return;
        toast('Your session on this bag has ended');
        setSession(null);
      };

      socket.on('cart_update', handleCartUpdate);
      socket.on('balance_low', handleBalanceLow);
      socket.on('checkout_success', handleCheckoutSuccess);
      socket.on('session_ended', handleSessionEnded);

      return () => {
        socket.off('cart_update', handleCartUpdate);
        socket.off('balance_low', handleBalanceLow);
        socket.off('checkout_success', handleCheckoutSuccess);
        socket.off('session_ended', handleSessionEnded);
      };
    }
  }, [session?._id]);

  const startSession = async (e) => {
    e.preventDefault();
    if (!bagIdToLink) return;

    try {
      setLoading(true);
      const res = await apiClient.post('/rfid/start-session', { bagId: bagIdToLink });
      setSession(res?.data || res);
      toast.success('Successfully linked to bag!');
    } catch (err) {
      toast.error('Failed to link bag');
    } finally {
      setLoading(false);
    }
  };

  // Simulates dropping an item (or taking it out) of the physical bag
  const simulateScan = async (rfidTag) => {
    try {
      const res = await apiClient.post('/rfid/simulate-scan', { rfidTag });
      const result = res?.data || res;
      if (result?.session) {
        setSession(result.session);
        if (result.totals?.balance !== undefined) setBalance(result.totals.balance);
        toast.success(`Item ${result.action}: ${result.product?.name || 'item'}`, { id: 'cart-item' });
        speakText(`${result.product?.name || 'Item'} ${result.action}`);
      }
    } catch (err) {
      const msg = err.message || 'Scan failed';
      toast.error(msg, { id: 'scan-error', duration: 6000 });
      if (/insufficient/i.test(msg)) speakText('Insufficient wallet balance');
    }
  };

  // Leave the bag without buying (only allowed while it is empty)
  const logoff = async () => {
    try {
      await apiClient.post('/devices/logoff');
      toast.success('Logged off. The bag is free for the next shopper.');
      setSession(null);
    } catch (err) {
      toast.error(err.message || 'Could not log off');
    }
  };

  // Receipt dismissed: this shopper is done with the bag
  const finishAndLeave = (path) => {
    setCompletedOrder(null);
    setSession(null);
    navigate(path);
  };

  const speakText = (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleCheckout = async () => {
    if (!session || !session.items || session.items.length === 0) {
      toast.error('Your bag is empty!');
      return;
    }

    try {
      setCheckoutLoading(true);
      const result = await checkoutService.processCheckout(session.bagId);
      toast.success('Autonomous Checkout Completed!');
      speakText('Autonomous payment completed. Thank you for shopping with Smart E-Bag!');
      setCompletedOrder(result);
    } catch (err) {
      toast.error(err.message || 'Checkout failed. Please check your wallet balance.');
      speakText('Checkout failed. Please check your wallet balance.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  // Option 2: pay this bag directly with UPI / card / net banking (wallet untouched)
  const handlePayWithRazorpay = async () => {
    if (!session || !session.items || session.items.length === 0) {
      toast.error('Your bag is empty!');
      return;
    }
    setCheckoutLoading(true);
    let paid = false;
    try {
      if (!(await loadRazorpay())) throw new Error('Could not load the payment window. Check your internet connection.');
      const order = await checkoutService.createCardOrder(session.bagId);

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: 'Smart E-Bag',
        description: `Bag ${session.bagId} checkout`,
        prefill: { name: user?.name, contact: user?.phone, email: user?.email?.startsWith('phone_') ? '' : user?.email, ...testModePrefill(order.keyId) },
        theme: { color: '#059669' },
        handler: async (response) => {
          paid = true;
          try {
            const result = await checkoutService.verifyCardPayment(response);
            toast.success('Payment received. Checkout complete!');
            speakText('Payment received. Thank you for shopping with Smart E-Bag!');
            setCompletedOrder(result);
          } catch (err) {
            toast.error(err.message || 'Could not confirm the payment');
          } finally {
            setCheckoutLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            if (!paid) {
              checkoutService.cancelCardPayment(session.bagId).catch(() => {});
              setCheckoutLoading(false);
            }
          }
        }
      });
      rzp.on('payment.failed', (r) => toast.error(r?.error?.description || 'Payment failed. You can try again.'));
      rzp.open();
    } catch (err) {
      toast.error(err.message || 'Could not start the payment');
      checkoutService.cancelCardPayment(session.bagId).catch(() => {});
      setCheckoutLoading(false);
    }
  };

  const handleGeofenceExit = async () => {
    if (!session || !session.items || session.items.length === 0) {
      toast.error('Your bag is empty!');
      return;
    }

    try {
      setCheckoutLoading(true);
      const res = await apiClient.post('/geofence/exit-gate', { bagId: session.bagId });
      const result = res?.data || res;
      toast.success('Store Exit Geofence Auto-Checkout Complete!');
      speakText('Store exit detected. Autonomous payment completed from your digital wallet!');
      setCompletedOrder(result);
    } catch (err) {
      toast.error(err.message || 'Geofence Security Alert!');
      speakText('Security Alert! Insufficient wallet balance for store exit.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (initialLoading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md">
        <div className="card px-6 py-10 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <ShoppingBag className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-semibold text-slate-900">No bag connected</h1>
          <p className="mt-1 text-sm text-slate-500">Scan the QR code on your bag&apos;s screen to start shopping.</p>
          <Link to="/scan" className="btn-primary mt-6 w-full">
            <ScanLine className="h-4 w-4" />
            Scan bag QR
          </Link>

          {import.meta.env.DEV && (
            <details className="mt-5 text-left">
              <summary className="cursor-pointer text-center text-xs font-medium text-slate-400">Developer: enter a bag ID</summary>
              <form onSubmit={startSession} className="mt-3 flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. BAG-101"
                  required
                  value={bagIdToLink}
                  onChange={(e) => setBagIdToLink(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                />
                <button type="submit" disabled={loading} className="btn-primary px-4">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Connect'}
                </button>
              </form>
            </details>
          )}
        </div>
      </div>
    );
  }

  const items = session.items || [];
  const currentTotal = session?.totalAmount || 0;
  const payable = Number((currentTotal * 1.05).toFixed(2));
  const budgetPercentage = Math.min(100, Math.round((currentTotal / (budgetLimit || 1)) * 100));
  const isOverBudget = currentTotal > budgetLimit;
  const walletShort = balance !== null && balance < payable;
  const empty = items.length === 0;

  return (
    <div className="mx-auto max-w-lg space-y-3">
      {/* Summary */}
      <div className="card p-3.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {session.bagId} connected
          </span>
          {empty && (
            <button onClick={logoff} className="text-xs font-medium text-slate-500 hover:text-red-600">
              Log off
            </button>
          )}
        </div>

        <div className="mt-3 flex items-end justify-between">
          <div>
            <p className="label-xs">Bag total</p>
            <p className="text-[28px] font-semibold leading-tight tracking-tight text-slate-900">{inr(currentTotal)}</p>
            <p className="text-xs text-slate-500">{inr(payable)} with 5% tax</p>
          </div>
          <div className="text-right">
            <p className="label-xs">Wallet</p>
            <p className={`text-base font-semibold ${walletShort ? 'text-red-600' : 'text-slate-900'}`}>
              {balance === null ? '-' : inr(balance)}
            </p>
          </div>
        </div>

        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
            {isEditingBudget ? (
              <span className="flex items-center gap-1">
                Budget &#8377;
                <input
                  type="number"
                  value={budgetLimit}
                  onChange={(e) => setBudgetLimit(Number(e.target.value))}
                  onBlur={() => setIsEditingBudget(false)}
                  onKeyDown={(e) => e.key === 'Enter' && setIsEditingBudget(false)}
                  className="w-20 rounded border border-brand-500 px-1.5 py-0.5 text-xs font-semibold text-slate-800 outline-none"
                  autoFocus
                />
              </span>
            ) : (
              <button onClick={() => setIsEditingBudget(true)} className="flex items-center gap-1 hover:text-slate-700">
                Budget {inr(budgetLimit).replace('.00', '')}
                <Pencil className="h-3 w-3" />
              </button>
            )}
            <span className={isOverBudget ? 'font-semibold text-red-600' : ''}>
              {isOverBudget ? `Over by ${inr(currentTotal - budgetLimit)}` : `${budgetPercentage}% used`}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isOverBudget ? 'bg-red-500' : budgetPercentage > 80 ? 'bg-amber-500' : 'bg-brand-500'
              }`}
              style={{ width: `${budgetPercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Items */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Items in your bag</h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{items.length}</span>
        </div>

        {empty ? (
          <div className="px-4 py-8 text-center">
            <Package className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">Your bag is empty</p>
            <p className="text-xs text-slate-500">Drop an item in the bag and it appears here instantly.</p>
          </div>
        ) : (
          <ul className="mt-1 max-h-[24dvh] divide-y divide-slate-100 overflow-y-auto">
            {items.map((item, idx) => {
              const img = item.product?.images?.[0]?.url;
              return (
                <li key={idx} className="flex items-center gap-3 px-4 py-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                    {img ? <img src={img} alt="" className="h-full w-full object-cover" /> : <Package className="h-5 w-5 text-slate-400" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{item.product?.name || 'Item'}</p>
                    <p className="truncate font-mono text-[10px] text-slate-400">{item.rfidTag}</p>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{inr(item.product?.price)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Payment */}
      <div className="card p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Pay for this bag</h2>
          <span className="text-sm font-semibold text-slate-900">{inr(payable)}</span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            onClick={handleCheckout}
            disabled={checkoutLoading || empty || walletShort}
            className="rounded-xl bg-brand-600 p-3 text-left text-white shadow-sm transition-colors hover:bg-brand-700 disabled:opacity-50"
          >
            {checkoutLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <div className="flex items-start gap-2">
                  <Wallet className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold leading-tight">Autonomous payment</p>
                    <p className="text-[11px] text-brand-100">{walletShort ? 'Wallet too low' : 'From your wallet'}</p>
                  </div>
                </div>
              </>
            )}
          </button>

          <button
            onClick={handlePayWithRazorpay}
            disabled={checkoutLoading || empty}
            className="rounded-xl border border-slate-300 bg-white p-3 text-left transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <div className="flex items-start gap-2">
              <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" />
              <div>
                <p className="text-sm font-semibold leading-tight text-slate-900">Pay with Razorpay</p>
                <p className="text-[11px] text-slate-500">UPI, card, net banking</p>
              </div>
            </div>
          </button>
        </div>
        {import.meta.env.DEV && <p className="mt-2 text-[10px] text-slate-400">Test mode: pick any bank, then press Success.</p>}
      </div>

      {/* Demo tools */}
      <details className="card group px-4 py-2.5">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-slate-600">
          <Wrench className="h-4 w-4" />
          Demo tools
        </summary>
        <p className="mt-2 text-xs text-slate-500">
          Simulate dropping an item into (or taking it out of) <strong>{session.bagId}</strong>:
        </p>
        <div className="mt-2 grid max-h-52 grid-cols-2 gap-2 overflow-y-auto pr-1">
          {catalog
            .filter((p) => p.rfidTags?.length)
            .sort((x, y) => x.price - y.price)
            .map((p) => (
              <button
                key={p._id}
                onClick={() => simulateScan(p.rfidTags[0])}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs transition-colors hover:border-brand-400 hover:bg-brand-50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-800">{p.name}</span>
                  <span className="text-slate-500">{inr(p.price).replace('.00', '')}</span>
                </span>
                <span className="ml-1 text-base font-semibold text-brand-600">+</span>
              </button>
            ))}
        </div>
        <button
          onClick={handleGeofenceExit}
          disabled={checkoutLoading || empty}
          className="btn-secondary mt-3 w-full py-2 text-xs"
          title="Simulates walking out through the store exit gate"
        >
          Simulate walking out of the store
        </button>
      </details>

      {/* Receipt after paying */}
      {completedOrder && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 text-center shadow-2xl sm:rounded-3xl">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </span>
            <h2 className="mt-3 text-xl font-semibold text-slate-900">Payment successful</h2>
            <p className="text-sm text-slate-500">
              {(completedOrder.order?.paymentMethod || completedOrder.paymentMethod) === 'Razorpay'
                ? 'Paid with Razorpay'
                : 'Paid from your wallet'}
            </p>

            <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">
              {inr(completedOrder.order?.totalAmount ?? completedOrder.totalAmount)}
            </p>

            <div className="mt-4 space-y-1.5 rounded-xl bg-slate-50 p-3 text-left text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Order</span>
                <span className="font-mono font-medium text-slate-800">{completedOrder.order?.orderNumber || completedOrder.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice</span>
                <span className="font-mono font-medium text-slate-800">{completedOrder.invoice?.invoiceNumber || completedOrder.invoiceNumber}</span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                onClick={() =>
                  checkoutService
                    .downloadInvoice(
                      completedOrder.order?._id || completedOrder.orderId,
                      completedOrder.invoice?.invoiceNumber || completedOrder.invoiceNumber
                    )
                    .catch(() => toast.error('Could not download the invoice'))
                }
                className="btn-primary"
              >
                <Download className="h-4 w-4" />
                Invoice PDF
              </button>
              <button onClick={() => finishAndLeave('/orders')} className="btn-secondary">
                <Receipt className="h-4 w-4" />
                My orders
              </button>
            </div>
            <button onClick={() => finishAndLeave('/scan')} className="mt-3 text-sm font-medium text-slate-500 hover:text-slate-800">
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SmartBagPage;
