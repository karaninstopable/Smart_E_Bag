import { Wallet } from '../models/Wallet.model.js';
import { Transaction } from '../models/Transaction.model.js';
import ApiError from '../utils/ApiError.js';
import { getRazorpay, verifyCheckoutSignature } from '../utils/razorpay.js';

const MIN_TOPUP = 10;
const MAX_TOPUP = 50000;

/**
 * Gets user's wallet. Creates one with default starting balance if it doesn't exist yet.
 */
export const getOrCreateWallet = async (userId) => {
  let wallet = await Wallet.findOne({ user: userId });
  if (!wallet) {
    wallet = await Wallet.create({ user: userId, balance: 10000.00, currency: 'INR' });
    // Record initial starting bonus transaction
    await Transaction.create({
      user: userId,
      wallet: wallet._id,
      type: 'topup',
      amount: 10000.00,
      paymentMethod: 'mock_gateway',
      description: 'Welcome Bonus Credit (INR)'
    });
  }
  return wallet;
};

/**
 * Step 1 of a gateway top-up: create a Razorpay order for `amount` rupees and a
 * PENDING ledger entry. The wallet is NOT credited here.
 */
export const createTopUpOrder = async (userId, amount) => {
  const rupees = Number(amount);
  if (!Number.isFinite(rupees) || rupees < MIN_TOPUP || rupees > MAX_TOPUP) {
    throw new ApiError(400, `Top-up must be between Rs ${MIN_TOPUP} and Rs ${MAX_TOPUP}`);
  }
  const razorpay = getRazorpay();
  if (!razorpay) throw new ApiError(503, 'Online payments are not configured on the server');

  const wallet = await getOrCreateWallet(userId);
  const paise = Math.round(rupees * 100);
  const order = await razorpay.orders.create({
    amount: paise,
    currency: 'INR',
    receipt: `tu_${Date.now()}`,
    notes: { userId: String(userId) }
  });

  const transaction = await Transaction.create({
    user: userId,
    wallet: wallet._id,
    type: 'topup',
    amount: paise / 100,
    paymentMethod: 'razorpay',
    status: 'pending',
    gateway: 'razorpay',
    gatewayOrderId: order.id,
    description: 'Wallet top-up via Razorpay (awaiting payment)'
  });

  return {
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: process.env.RAZORPAY_KEY_ID,
    transactionId: transaction._id
  };
};

/**
 * Credits the wallet for a paid Razorpay order. Safe to call any number of times
 * (checkout callback + webhook): only the first call that flips the ledger entry
 * from pending to completed adds the money.
 */
export const creditPaidOrder = async (gatewayOrderId, gatewayPaymentId, userId = null) => {
  const filter = { gatewayOrderId, type: 'topup', gateway: 'razorpay', status: 'pending' };
  if (userId) filter.user = userId;

  const txn = await Transaction.findOneAndUpdate(
    filter,
    { status: 'completed', gatewayPaymentId, description: 'Wallet top-up via Razorpay' },
    { new: true }
  );

  if (!txn) {
    // Already processed (or unknown). Return the current state, never credit twice.
    const existing = await Transaction.findOne({ gatewayOrderId, type: 'topup', ...(userId ? { user: userId } : {}) });
    if (!existing) throw new ApiError(404, 'Unknown payment order');
    const wallet = await Wallet.findById(existing.wallet);
    return { wallet, transaction: existing, credited: false };
  }

  const wallet = await Wallet.findOneAndUpdate(
    { _id: txn.wallet },
    { $inc: { balance: txn.amount } },
    { new: true }
  );
  return { wallet, transaction: txn, credited: true };
};

/**
 * Step 2: the browser reports a finished payment. We trust only the signature,
 * and the amount comes from OUR pending ledger entry, never from the client.
 */
export const verifyTopUp = async (userId, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    throw new ApiError(400, 'Payment details are incomplete');
  }
  if (!verifyCheckoutSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    throw new ApiError(400, 'Payment verification failed. If money was deducted it will be credited automatically.');
  }
  return creditPaidOrder(razorpay_order_id, razorpay_payment_id, userId);
};

/**
 * Tops up funds into user wallet WITHOUT a payment. Development only (see controller).
 */
export const topUpWallet = async (userId, amount, paymentMethod = 'mock_gateway') => {
  if (!amount || amount <= 0) {
    throw new ApiError(400, 'Top-up amount must be greater than zero');
  }

  const wallet = await getOrCreateWallet(userId);

  wallet.balance += amount;
  await wallet.save();

  const transaction = await Transaction.create({
    user: userId,
    wallet: wallet._id,
    type: 'topup',
    amount,
    paymentMethod,
    status: 'completed',
    description: `Wallet Top-Up via ${paymentMethod}`
  });

  return { wallet, transaction };
};

/**
 * Gets transaction ledger for a user.
 */
export const getUserTransactions = async (userId) => {
  return await Transaction.find({ user: userId }).sort({ createdAt: -1 });
};

/**
 * Deducts balance for purchases.
 */
export const deductBalance = async (userId, amount, description = 'Smart Bag Purchase') => {
  const wallet = await getOrCreateWallet(userId);

  if (wallet.balance < amount) {
    throw new ApiError(400, `Insufficient wallet balance. Total: Rs ${amount.toFixed(2)}, Available: Rs ${wallet.balance.toFixed(2)}`);
  }

  wallet.balance -= amount;
  await wallet.save();

  const transaction = await Transaction.create({
    user: userId,
    wallet: wallet._id,
    type: 'purchase',
    amount,
    paymentMethod: 'wallet_internal',
    status: 'completed',
    description
  });

  return { wallet, transaction };
};
