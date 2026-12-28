import apiClient from './apiClient';

export const checkoutService = {
  processCheckout: async (bagId) => {
    const res = await apiClient.post('/checkout/process', { bagId });
    return res?.data || res;
  },
  // Option 2: pay this bag with Razorpay (UPI / card / net banking); the wallet is not used
  createCardOrder: async (bagId) => {
    const res = await apiClient.post('/checkout/razorpay/order', { bagId });
    return res?.data || res;
  },
  verifyCardPayment: async (payload) => {
    const res = await apiClient.post('/checkout/razorpay/verify', payload);
    return res?.data || res;
  },
  cancelCardPayment: async (bagId) => {
    const res = await apiClient.post('/checkout/razorpay/cancel', { bagId });
    return res?.data || res;
  },
  // Downloads the invoice as a PDF file
  downloadInvoice: async (orderId, invoiceNumber = 'invoice') => {
    const blob = await apiClient.get(`/checkout/orders/${orderId}/invoice`, { responseType: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${invoiceNumber}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  getOrders: async () => {
    const res = await apiClient.get('/checkout/orders');
    return res?.data || res;
  },
  getOrderDetails: async (orderId) => {
    const res = await apiClient.get(`/checkout/orders/${orderId}`);
    return res?.data || res;
  }
};
