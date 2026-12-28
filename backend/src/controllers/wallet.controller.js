import asyncHandler from '../utils/asyncHandler.js';
import ApiResponse from '../utils/ApiResponse.js';
import * as walletService from '../services/wallet.service.js';
import * as checkoutService from '../services/checkout.service.js';
import { Transaction } from '../models/Transaction.model.js';
import { isRazorpayConfigured, verifyWebhookSignature } from '../utils/razorpay.js';

export const getWallet = asyncHandler(async (req, res) => {
  const wallet = await walletService.getOrCreateWallet(req.user._id);
  res.status(200).json(new ApiResponse(200, wallet, 'Wallet fetched successfully'));
});

export const topUp = asyncHandler(async (req, res) => {
  // Free top-up (no payment) is a development convenience only. With real
  // payments configured, or in production, wallets are credited by Razorpay only.
  if (process.env.DEV_LOGIN !== 'true' || process.env.NODE_ENV === 'production' || isRazorpayConfigured()) {
    return res.status(403).json(new ApiResponse(403, null, 'Direct top-up is disabled. Add money through the payment gateway.'));
  }
  const { amount, paymentMethod } = req.body;
  const result = await walletService.topUpWallet(req.user._id, Number(amount), paymentMethod);
  res.status(200).json(new ApiResponse(200, result, 'Wallet topped up successfully'));
});

export const getTransactions = asyncHandler(async (req, res) => {
  const transactions = await walletService.getUserTransactions(req.user._id);
  res.status(200).json(new ApiResponse(200, transactions, 'Transactions fetched successfully'));
});

// POST /api/wallet/razorpay/order  { amount }  -> data the checkout popup needs
export const createRazorpayOrder = asyncHandler(async (req, res) => {
  const result = await walletService.createTopUpOrder(req.user._id, req.body.amount);
  res.status(201).json(new ApiResponse(201, result, 'Payment order created'));
});

// POST /api/wallet/razorpay/verify  { razorpay_order_id, razorpay_payment_id, razorpay_signature }
export const verifyRazorpayPayment = asyncHandler(async (req, res) => {
  const { wallet, credited } = await walletService.verifyTopUp(req.user._id, req.body);
  res.status(200).json(new ApiResponse(200, { wallet, credited }, credited ? 'Wallet topped up' : 'Payment already processed'));
});

// POST /api/wallet/razorpay/webhook  (raw body, signed by Razorpay). Backup path in case
// the browser closes before calling /verify.
export const razorpayWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const raw = req.body; // Buffer (express.raw)
  if (!Buffer.isBuffer(raw) || !verifyWebhookSignature(raw, signature)) {
    return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
  }

  const event = JSON.parse(raw.toString('utf8'));
  const payment = event?.payload?.payment?.entity;
  if ((event.event === 'payment.captured' || event.event === 'order.paid') && payment?.order_id) {
    const txn = await Transaction.findOne({ gatewayOrderId: payment.order_id });
    if (txn?.type === 'purchase') {
      await checkoutService.completeCardCheckout(payment.order_id, payment.id); // bag payment
    } else {
      await walletService.creditPaidOrder(payment.order_id, payment.id); // wallet top-up
    }
  }
  res.status(200).json({ success: true });
});
