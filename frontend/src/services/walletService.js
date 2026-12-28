import apiClient from './apiClient';

export const walletService = {
  getWallet: async () => {
    const res = await apiClient.get('/wallet');
    return res?.data || res;
  },
  topUp: async (amount, paymentMethod = 'mock_gateway') => {
    const res = await apiClient.post('/wallet/topup', { amount, paymentMethod });
    return res?.data || res;
  },
  // Razorpay top-up: 1) create an order on our server, 2) pay in the popup, 3) server verifies the signature
  createTopUpOrder: async (amount) => {
    const res = await apiClient.post('/wallet/razorpay/order', { amount });
    return res?.data || res;
  },
  verifyTopUp: async (payload) => {
    const res = await apiClient.post('/wallet/razorpay/verify', payload);
    return res?.data || res;
  },
  getTransactions: async () => {
    const res = await apiClient.get('/wallet/transactions');
    return res?.data || res;
  }
};
