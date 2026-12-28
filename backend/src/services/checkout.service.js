import { ShoppingSession } from '../models/ShoppingSession.model.js';
import { Product } from '../models/Product.model.js';
import { Order } from '../models/Order.model.js';
import { Invoice } from '../models/Invoice.model.js';
import { Transaction } from '../models/Transaction.model.js';
import { User } from '../models/User.model.js';
import * as walletService from './wallet.service.js';
import ApiError from '../utils/ApiError.js';
import { getIO } from '../sockets/index.js';
import { endSession } from './device.service.js';
import { getRazorpay, verifyCheckoutSignature } from '../utils/razorpay.js';

const TAX_RATE = 0.05; // keep in sync with rfid.service.js
const PAYMENT_LOCK_MS = 10 * 60 * 1000;

const computeTotals = (subtotal) => {
  const tax = Number((subtotal * TAX_RATE).toFixed(2));
  return { subtotal, tax, totalAmount: Number((subtotal + tax).toFixed(2)) };
};

const loadActiveSession = async (userId, bagId) => {
  const session = await ShoppingSession.findOne({ bagId, user: userId, status: 'active' }).populate('items.product');
  if (!session) {
    throw new ApiError(404, 'No active shopping session of yours found for this bag');
  }
  if (!session.items || session.items.length === 0) {
    throw new ApiError(400, 'Cannot checkout an empty bag');
  }
  return session;
};

/**
 * Everything that happens AFTER the money has been taken, whichever way it was
 * paid (wallet or Razorpay): order, invoice, stock, end the session, notify.
 */
const finalizeOrder = async (session, user, totals, paymentMethod) => {
  const { subtotal, tax, totalAmount } = totals;

  const orderItems = session.items.map((item) => ({
    product: item.product._id,
    name: item.product.name,
    price: item.product.price,
    rfidTag: item.rfidTag,
    quantity: 1
  }));

  const order = await Order.create({
    user: user._id,
    bagId: session.bagId,
    items: orderItems,
    subtotal,
    tax,
    totalAmount,
    paymentStatus: 'paid',
    paymentMethod,
    orderStatus: 'completed'
  });

  const invoice = await Invoice.create({
    order: order._id,
    user: user._id,
    customerName: user.name,
    customerEmail: user.email,
    items: orderItems,
    subtotal,
    tax,
    totalAmount,
    paymentMethod
  });

  order.invoiceNumber = invoice.invoiceNumber;
  await order.save();

  for (const item of session.items) {
    await Product.findByIdAndUpdate(item.product._id, { $inc: { stock: -1 } });
  }

  // Frees the bag and logs the shopper off the device
  await endSession(session, 'completed', 'checkout_complete', {
    orderNumber: order.orderNumber,
    totalAmount,
    paymentMethod
  });

  try {
    getIO().to(`session:${session._id}`).emit('checkout_success', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      invoiceNumber: invoice.invoiceNumber,
      totalAmount,
      paymentMethod
    });
  } catch (err) {
    console.error('Socket notification error on checkout:', err.message);
  }

  return { order, invoice };
};

/**
 * Option 1 - AUTONOMOUS: pay from the Smart Wallet.
 */
export const processCheckout = async (userId, bagId) => {
  const session = await loadActiveSession(userId, bagId);
  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, 'User not found');

  const totals = computeTotals(session.totalAmount);

  await walletService.deductBalance(
    userId,
    totals.totalAmount,
    `Smart E-Bag Checkout (${session.items.length} items)`
  );

  return finalizeOrder(session, user, totals, 'Smart Wallet');
};

/**
 * Option 2 - RAZORPAY step 1: create a payment order for this bag's total
 * (UPI / card / net banking). The wallet is not used. The cart is frozen
 * until the payment is verified or cancelled.
 */
export const createCardCheckoutOrder = async (userId, bagId) => {
  const razorpay = getRazorpay();
  if (!razorpay) throw new ApiError(503, 'Online payments are not configured on the server');

  const session = await loadActiveSession(userId, bagId);
  const { totalAmount } = computeTotals(session.totalAmount);
  const paise = Math.round(totalAmount * 100);

  const order = await razorpay.orders.create({
    amount: paise,
    currency: 'INR',
    receipt: `co_${Date.now()}`,
    notes: { userId: String(userId), bagId, sessionId: String(session._id) }
  });

  session.paymentLockedUntil = new Date(Date.now() + PAYMENT_LOCK_MS);
  await session.save();

  const wallet = await walletService.getOrCreateWallet(userId);
  await Transaction.create({
    user: userId,
    wallet: wallet._id,
    type: 'purchase',
    amount: paise / 100,
    paymentMethod: 'razorpay',
    status: 'pending',
    gateway: 'razorpay',
    gatewayOrderId: order.id,
    session: session._id,
    description: `Smart E-Bag checkout via Razorpay (${session.items.length} items, awaiting payment)`
  });

  return {
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: process.env.RAZORPAY_KEY_ID
  };
};

/**
 * RAZORPAY step 2 (called by the browser callback AND the webhook): once the
 * payment is confirmed, finish the order exactly once.
 */
export const completeCardCheckout = async (gatewayOrderId, gatewayPaymentId, userId = null) => {
  const base = { gatewayOrderId, type: 'purchase', gateway: 'razorpay', ...(userId ? { user: userId } : {}) };

  let txn = await Transaction.findOneAndUpdate(
    { ...base, status: 'pending' },
    { status: 'completed', gatewayPaymentId, description: 'Smart E-Bag checkout via Razorpay' },
    { new: true }
  );

  if (!txn) {
    const existing = await Transaction.findOne(base);
    if (!existing) throw new ApiError(404, 'Unknown payment order');
    if (existing.order) {
      const order = await Order.findById(existing.order);
      const invoice = await Invoice.findOne({ order: existing.order });
      return { order, invoice, alreadyProcessed: true };
    }
    if (existing.status !== 'completed') throw new ApiError(409, 'This payment is not completed');
    txn = existing; // paid but the order was not finished (server stopped midway): finish it now
  }

  const session = await ShoppingSession.findOne({ _id: txn.session, status: 'active' }).populate('items.product');
  if (!session) throw new ApiError(409, 'The shopping session for this payment is already closed. Contact support with payment id ' + (txn.gatewayPaymentId || gatewayPaymentId));

  const user = await User.findById(txn.user);
  const totals = computeTotals(session.totalAmount);
  if (Math.abs(totals.totalAmount - txn.amount) > 0.01) {
    console.error(`Checkout amount mismatch: paid ${txn.amount}, cart ${totals.totalAmount} (order ${gatewayOrderId})`);
  }

  const result = await finalizeOrder(session, user, { ...totals, totalAmount: txn.amount }, 'Razorpay');
  txn.order = result.order._id;
  await txn.save();
  return result;
};

export const verifyCardCheckout = async (userId, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    throw new ApiError(400, 'Payment details are incomplete');
  }
  if (!verifyCheckoutSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    throw new ApiError(400, 'Payment verification failed. If money was deducted it will be confirmed automatically.');
  }
  return completeCardCheckout(razorpay_order_id, razorpay_payment_id, userId);
};

/**
 * The customer closed the payment window without paying: unfreeze the cart.
 */
export const cancelCardCheckout = async (userId, bagId) => {
  await ShoppingSession.updateOne(
    { bagId, user: userId, status: 'active' },
    { $unset: { paymentLockedUntil: 1 } }
  );
  return { cancelled: true };
};

/**
 * Gets orders for a user.
 */
export const getUserOrders = async (userId) => {
  return await Order.find({ user: userId }).sort({ createdAt: -1 });
};

/**
 * Gets single order with invoice.
 */
export const getOrderDetails = async (userId, orderId) => {
  const order = await Order.findOne({ _id: orderId, user: userId }).populate('items.product');
  if (!order) {
    throw new ApiError(404, 'Order not found');
  }

  const invoice = await Invoice.findOne({ order: order._id });
  return { order, invoice };
};
