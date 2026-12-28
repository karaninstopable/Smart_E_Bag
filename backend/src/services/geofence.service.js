import { ShoppingSession } from '../models/ShoppingSession.model.js';
import { Wallet } from '../models/Wallet.model.js';
import * as checkoutService from './checkout.service.js';
import ApiError from '../utils/ApiError.js';
import { getIO } from '../sockets/index.js';
import { endSession } from './device.service.js';

// Store Coordinates (e.g. Smart Supermarket Main Entrance)
export const STORE_LOCATION = {
  latitude: 12.9716,
  longitude: 77.5946,
  geofenceRadiusMeters: 50 // 50 meters boundary
};

/**
 * Triggered when a customer crosses the store exit geofence boundary.
 */
export const processStoreExit = async (userId, bagId, userLat, userLng) => {
  // 1. Find active session for this bag
  const session = await ShoppingSession.findOne({ bagId, user: userId, status: 'active' }).populate('items.product');
  if (!session) {
    return { status: 'no_active_session', message: 'No active session for bag' };
  }

  if (!session.items || session.items.length === 0) {
    await endSession(session, 'abandoned', 'exit_empty');
    return { status: 'empty_bag_exit', message: 'Customer exited with empty bag' };
  }

  const subtotal = session.totalAmount;
  const totalAmount = Number((subtotal * 1.05).toFixed(2)); // Total with 5% tax

  // 2. Check customer wallet balance
  const wallet = await Wallet.findOne({ user: userId });
  const availableBalance = wallet?.balance || 0;

  if (availableBalance < totalAmount) {
    // 🚨 SECURITY ANTI-THEFT ALARM: Customer is leaving store with unpaid items & insufficient funds!
    try {
      const io = getIO();
      io.emit('security_alert', {
        type: 'UNPAID_ITEMS_EXIT_ATTEMPT',
        bagId,
        user: userId,
        totalAmount,
        availableBalance,
        shortfall: Number((totalAmount - availableBalance).toFixed(2)),
        itemsCount: session.items.length,
        timestamp: new Date()
      });
    } catch (err) {
      console.error('Security alert emission failed:', err.message);
    }

    throw new ApiError(
      402,
      `🚨 SECURITY ALARM: You are exiting the store with items totaling ₹${totalAmount.toFixed(2)}, but your wallet balance is only ₹${availableBalance.toFixed(2)}. Please top up your wallet!`
    );
  }

  // 3. Autonomous Checkout upon store exit
  const checkoutResult = await checkoutService.processCheckout(userId, bagId);

  return {
    status: 'autonomous_exit_checkout_success',
    order: checkoutResult.order,
    invoice: checkoutResult.invoice
  };
};
