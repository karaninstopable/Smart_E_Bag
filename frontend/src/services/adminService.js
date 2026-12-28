import apiClient from './apiClient';

export const adminService = {
  getAnalytics: async () => {
    const res = await apiClient.get('/admin/analytics');
    return res?.data || res;
  },
  getSalesSummary: async (days = 30) => {
    const res = await apiClient.get('/admin/sales-summary', { params: { days } });
    return res?.data || res;
  },
  // Owner: every purchase in the store
  getAllOrders: async () => {
    const res = await apiClient.get('/admin/orders');
    return res?.data || res;
  },
  downloadInvoice: async (orderId, invoiceNumber = 'invoice') => {
    const blob = await apiClient.get(`/admin/orders/${orderId}/invoice`, { responseType: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${invoiceNumber}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  getLiveSessions: async () => {
    const res = await apiClient.get('/admin/sessions');
    return res?.data || res;
  }
};
