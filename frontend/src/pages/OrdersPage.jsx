import React, { useState, useEffect } from 'react';
import { Receipt, Loader2, ChevronRight, Download, X, ScanLine } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { checkoutService } from '../services/checkoutService';
import { inr, shortDate } from '../utils/format';

const OrdersPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        setLoading(true);
        setOrders((await checkoutService.getOrders()) || []);
      } catch (err) {
        toast.error('Could not load your orders');
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

  const openInvoice = async (orderId) => {
    try {
      setOpening(true);
      const data = await checkoutService.getOrderDetails(orderId);
      setSelectedOrder(data.order);
      setSelectedInvoice(data.invoice);
    } catch (err) {
      toast.error('Could not open this invoice');
    } finally {
      setOpening(false);
    }
  };

  const close = () => {
    setSelectedOrder(null);
    setSelectedInvoice(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
      </div>
    );
  }

  const spent = orders.reduce((a, o) => a + (o.totalAmount || 0), 0);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Orders</h1>
          <p className="text-sm text-slate-500">Your past purchases and invoices</p>
        </div>
        {orders.length > 0 && (
          <div className="text-right">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{orders.length} orders</p>
            <p className="text-sm font-semibold text-slate-900">{inr(spent)}</p>
          </div>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="card px-6 py-12 text-center">
          <Receipt className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-800">No orders yet</p>
          <p className="mt-1 text-xs text-slate-500">Your purchases will appear here after your first checkout.</p>
          <Link to="/scan" className="btn-primary mt-5 inline-flex">
            <ScanLine className="h-4 w-4" />
            Scan a bag
          </Link>
        </div>
      ) : (
        <ul className="card max-h-[calc(100dvh-250px)] divide-y divide-slate-100 overflow-y-auto">
          {orders.map((order) => (
            <li key={order._id}>
              <button
                onClick={() => openInvoice(order._id)}
                disabled={opening}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Receipt className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {order.items?.length || 0} item{order.items?.length === 1 ? '' : 's'} &middot; {order.bagId}
                  </p>
                  <p className="text-xs text-slate-500">
                    {shortDate(order.createdAt)} &middot; {order.paymentMethod}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-slate-900">{inr(order.totalAmount)}</p>
                  <p className="text-[11px] font-medium text-emerald-600">Paid</p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Invoice sheet */}
      {selectedOrder && selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" onClick={close}>
          <div
            className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Invoice</h2>
                <p className="font-mono text-xs text-slate-500">{selectedInvoice.invoiceNumber}</p>
              </div>
              <button onClick={close} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
              <div>
                <p className="label-xs">Date</p>
                <p className="mt-0.5 font-medium text-slate-800">{shortDate(selectedInvoice.createdAt)}</p>
              </div>
              <div>
                <p className="label-xs">Payment</p>
                <p className="mt-0.5 font-medium text-slate-800">{selectedInvoice.paymentMethod}</p>
              </div>
              <div>
                <p className="label-xs">Order</p>
                <p className="mt-0.5 font-mono font-medium text-slate-800">{selectedOrder.orderNumber}</p>
              </div>
              <div>
                <p className="label-xs">Bag</p>
                <p className="mt-0.5 font-medium text-slate-800">{selectedOrder.bagId}</p>
              </div>
            </div>

            <ul className="mt-4 divide-y divide-slate-100">
              {selectedInvoice.items?.map((item, idx) => (
                <li key={idx} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="min-w-0 truncate pr-3 font-medium text-slate-800">{item.name}</span>
                  <span className="font-semibold text-slate-900">{inr(item.price)}</span>
                </li>
              ))}
            </ul>

            <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{inr(selectedInvoice.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax (5%)</span>
                <span>{inr(selectedInvoice.tax)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-semibold text-slate-900">
                <span>Total paid</span>
                <span>{inr(selectedInvoice.totalAmount)}</span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                onClick={() =>
                  checkoutService
                    .downloadInvoice(selectedOrder._id, selectedInvoice.invoiceNumber)
                    .catch(() => toast.error('Could not download the invoice'))
                }
                className="btn-primary"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </button>
              <button onClick={close} className="btn-secondary">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrdersPage;
