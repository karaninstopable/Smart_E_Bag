import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Download, Search, ChevronDown, ChevronUp } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminService } from '../../services/adminService';
import { inr, shortDate } from '../../utils/format';

// Rows shown before "Show all". Keeps the table short enough for one phone screenshot.
const PREVIEW_ROWS = 8;

/**
 * Shop owner only: every purchase in the store (all customers, all bags).
 * Customers never see this; they only see their own orders on the Orders page.
 *
 * On a phone the table is compact (customer, items, total, PDF) and fits the screen
 * width without sideways scrolling; the full set of columns appears from the `sm` size up.
 */
const AllOrdersTab = () => {
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['owner-orders'],
    queryFn: () => adminService.getAllOrders(),
    refetchInterval: 30000,
  });

  const q = search.trim().toLowerCase();
  const matches = q
    ? orders.filter((o) =>
        [o.orderNumber, o.bagId, o.user?.name, o.user?.phone, o.paymentMethod, ...(o.items || []).map((i) => i.name)]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      )
    : orders;
  // A search already narrows the list, so only trim the unfiltered view
  const rows = q || showAll ? matches : matches.slice(0, PREVIEW_ROWS);
  const total = matches.reduce((a, o) => a + (o.totalAmount || 0), 0);
  const hidden = matches.length - rows.length;

  const download = (o) =>
    adminService.downloadInvoice(o._id, o.invoiceNumber || o.orderNumber).catch(() => toast.error('Could not download the invoice'));

  return (
    <div className="glass-card overflow-hidden rounded-2xl border border-slate-200 sm:rounded-3xl">
      <div className="flex flex-col justify-between gap-2 border-b border-slate-200 p-3 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h3 className="text-base font-semibold text-slate-900 sm:text-xl">All customer orders</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {matches.length} orders &middot; {inr(total)}
          </p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, bag, item"
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500 sm:w-72"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
        </div>
      ) : rows.length === 0 ? (
        <p className="p-10 text-center text-slate-500">No orders found.</p>
      ) : (
        <>
          <div className={showAll && matches.length > 14 ? 'max-h-[60dvh] overflow-y-auto' : ''}>
            <table className="w-full table-fixed text-left text-xs sm:table-auto sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500 sm:text-xs">
                  <th className="hidden p-3 sm:table-cell">Date</th>
                  <th className="hidden p-3 sm:table-cell">Order</th>
                  <th className="px-3 py-2 sm:p-3">Customer</th>
                  <th className="hidden p-3 sm:table-cell">Bag</th>
                  <th className="w-9 px-1 py-2 text-center sm:hidden">Qty</th>
                  <th className="hidden p-3 sm:table-cell">Items</th>
                  <th className="hidden p-3 sm:table-cell">Payment</th>
                  <th className="w-[84px] px-2 py-2 text-right sm:w-auto sm:p-3">Total</th>
                  <th className="w-9 px-1 py-2 sm:w-auto sm:p-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o._id} className="border-b border-slate-100 align-middle hover:bg-slate-50/60">
                    <td className="hidden whitespace-nowrap p-3 text-slate-600 sm:table-cell">{shortDate(o.createdAt)}</td>
                    <td className="hidden p-3 font-mono text-xs sm:table-cell">{o.orderNumber}</td>

                    {/* Customer: on a phone this one cell also carries the date and bag */}
                    <td className="min-w-0 px-3 py-1.5 sm:p-3">
                      <p className="truncate font-semibold text-slate-800">{o.user?.name?.replace(/\(.*?\)/g, '').trim() || 'Customer'} <span className="font-normal text-slate-400 sm:hidden">{o.user?.phone ? `..${o.user.phone.slice(-4)}` : ''}</span></p>
                      <p className="truncate text-[11px] text-slate-500 sm:hidden">
                        {shortDate(o.createdAt)} &middot; {o.bagId}
                      </p>
                      <p className="hidden text-xs text-slate-500 sm:block">{o.user?.phone || o.user?.email}</p>
                    </td>

                    <td className="hidden p-3 font-mono text-xs sm:table-cell">{o.bagId}</td>
                    <td className="px-1 py-1.5 text-center font-medium text-slate-700 sm:hidden">{o.items?.length || 0}</td>
                    <td className="hidden max-w-[220px] p-3 text-xs text-slate-600 sm:table-cell">{(o.items || []).map((i) => i.name).join(', ')}</td>
                    <td className="hidden p-3 text-xs sm:table-cell">{o.paymentMethod}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right font-semibold text-slate-900 sm:p-3">{inr(o.totalAmount)}</td>
                    <td className="px-1 py-1.5 sm:p-3">
                      <button
                        onClick={() => download(o)}
                        className="rounded-lg bg-brand-50 p-1.5 text-brand-700 hover:bg-brand-100 sm:p-2"
                        title="Download PDF invoice"
                        aria-label="Download PDF invoice"
                      >
                        <Download className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!q && matches.length > PREVIEW_ROWS && (
            <button
              onClick={() => setShowAll((v) => !v)}
              className="flex w-full items-center justify-center gap-1 border-t border-slate-100 py-2.5 text-sm font-medium text-brand-700 hover:bg-slate-50"
            >
              {showAll ? (
                <>Show latest {PREVIEW_ROWS} <ChevronUp className="h-4 w-4" /></>
              ) : (
                <>Show all {matches.length} orders ({hidden} more) <ChevronDown className="h-4 w-4" /></>
              )}
            </button>
          )}
        </>
      )}
    </div>
  );
};

export default AllOrdersTab;
