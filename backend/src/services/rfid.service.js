import { ShoppingSession } from '../models/ShoppingSession.model.js';
import { Product } from '../models/Product.model.js';
import ApiError from '../utils/ApiError.js';
import { getIO } from '../sockets/index.js';
import { getOrCreateWallet } from './wallet.service.js';

const TAX_RATE = 0.05; // keep in sync with checkout.service.js

const buildTotals = (subtotal, balance) => {
  const tax = Number((subtotal * TAX_RATE).toFixed(2));
  return { subtotal, tax, grandTotal: Number((subtotal + tax).toFixed(2)), balance };
};

/**
 * Handles an incoming RFID scan event from the Smart Bag hardware.
 * If the tag is already in the bag, it removes it. If it's not, it adds it.
 */
export const processRfidScan = async (bagId, rfidTag) => {
  // 1. Find the active shopping session for this bag
  const session = await ShoppingSession.findOne({ bagId, status: 'active' });
  if (!session) {
    throw new ApiError(404, 'No active shopping session found for this bag');
  }

  if (session.paymentLockedUntil && session.paymentLockedUntil > new Date()) {
    throw new ApiError(409, 'Payment in progress. Finish or cancel the payment before changing the bag.');
  }

  // 2. Identify the product associated with this RFID tag
  const product = await Product.findOne({ rfidTags: rfidTag });
  if (!product) {
    throw new ApiError(404, 'Unrecognized RFID tag: Product not found in catalog');
  }

  // 3. Check if the item is already in the bag
  const existingItemIndex = session.items.findIndex(item => item.rfidTag === rfidTag);

  let action = '';

  if (existingItemIndex > -1) {
    // Item is removed from the bag
    session.items.splice(existingItemIndex, 1);
    action = 'removed';
  } else {
    // Block the item if the wallet cannot cover it (incl. tax) - the shopper
    // finds out at the bag, not at the exit gate.
    const wallet = await getOrCreateWallet(session.user);
    const projected = buildTotals(session.totalAmount + product.price, wallet.balance);
    if (projected.grandTotal > wallet.balance) {
      const shortfall = Number((projected.grandTotal - wallet.balance).toFixed(2));
      try {
        getIO().to(`session:${session._id}`).emit('balance_low', {
          product,
          needed: shortfall,
          balance: wallet.balance
        });
      } catch (error) {
        console.error('Socket emission failed:', error.message);
      }
      throw new ApiError(402, `Insufficient wallet balance for ${product.name}. Add Rs ${shortfall.toFixed(2)} to continue.`);
    }

    // Item is added to the bag
    session.items.push({
      product: product._id,
      rfidTag
    });
    action = 'added';
  }

  // Save the session (pre-save hook will recalculate totalAmount)
  await session.save();

  // Re-populate to get full product details for the frontend
  await session.populate('items.product');

  const wallet = await getOrCreateWallet(session.user);
  const totals = buildTotals(session.totalAmount, wallet.balance);

  // 4. Emit live update via Socket.io to the specific session room
  try {
    const io = getIO();
    io.to(`session:${session._id}`).emit('cart_update', {
      action,
      product: product,
      totals,
      session: {
        items: session.items,
        totalAmount: session.totalAmount
      }
    });
  } catch (error) {
    console.error('Socket emission failed:', error.message);
  }

  return { action, session, product, totals };
};

/**
 * The shopper's current active session (with products and wallet totals),
 * or null. Lets the phone restore the live cart right after a QR scan.
 */
export const getActiveSession = async (userId) => {
  const session = await ShoppingSession.findOne({ user: userId, status: 'active' })
    .sort({ createdAt: -1 })
    .populate('items.product');
  if (!session) return null;

  const wallet = await getOrCreateWallet(userId);
  return { session, totals: buildTotals(session.totalAmount, wallet.balance) };
};

/**
 * Starts a new shopping session when a user scans the bag's QR code.
 */
export const startSession = async (userId, bagId) => {
  // Close any existing active sessions for this bag
  await ShoppingSession.updateMany(
    { bagId, status: 'active' },
    { status: 'abandoned' }
  );

  const session = await ShoppingSession.create({
    user: userId,
    bagId,
    status: 'active',
    items: []
  });

  return session;
};
