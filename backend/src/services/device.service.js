import crypto from 'crypto';
import { Device } from '../models/Device.model.js';
import { PairingToken } from '../models/PairingToken.model.js';
import { ShoppingSession } from '../models/ShoppingSession.model.js';
import { hashSecret } from '../middleware/deviceAuth.middleware.js';
import { startSession } from './rfid.service.js';
import { getIO } from '../sockets/index.js';
import { getOrCreateWallet } from './wallet.service.js';
import ApiError from '../utils/ApiError.js';
import { getPublicAppUrl } from '../utils/networkAddress.js';

/**
 * Single place where a shopping session finishes. Marks it, frees the bag
 * (status 'idle', so the device shows a NEW QR for the next shopper) and tells
 * the device and the shopper's phone with a `session_ended` event.
 * `status`: 'completed' | 'abandoned'. `reason` is a short machine-readable
 * code: checkout_complete | exit_empty | shopper_logout | idle_timeout | bag_reset.
 */
export const endSession = async (session, status, reason, extra = {}) => {
  session.status = status;
  await session.save();
  await Device.updateOne({ deviceId: session.bagId }, { status: 'idle' });
  // Any QR still pending for this bag must not outlive the session.
  await PairingToken.updateMany({ deviceId: session.bagId, status: 'pending' }, { status: 'expired' });

  try {
    getIO().to(`session:${session._id}`).emit('session_ended', {
      deviceId: session.bagId,
      sessionId: session._id,
      reason,
      status,
      ...extra
    });
  } catch (err) {
    console.error('Socket emission failed:', err.message);
  }
};

const PAIRING_TTL_MS = 2 * 60 * 1000; // QR is valid for 2 minutes

/**
 * Registers a device and returns its secret ONCE. Only the hash is stored.
 */
export const registerDevice = async (deviceId) => {
  const id = String(deviceId || '').trim().toUpperCase();
  if (!id) throw new ApiError(400, 'deviceId is required');
  if (await Device.findOne({ deviceId: id })) {
    throw new ApiError(409, `Device ${id} is already registered`);
  }

  const secret = crypto.randomBytes(24).toString('hex');
  const device = await Device.create({ deviceId: id, secretHash: hashSecret(secret) });
  return { deviceId: device.deviceId, secret };
};

/**
 * DEVELOPMENT ONLY: registers (or re-keys) a demo bag and returns its secret so
 * the on-screen device simulator can show a QR with zero setup.
 * 404 unless DEV_LOGIN=true and NODE_ENV is not production.
 */
export const devBootstrapDevice = async (deviceId = 'BAG-DEMO') => {
  if (process.env.DEV_LOGIN !== 'true' || process.env.NODE_ENV === 'production') {
    throw new ApiError(404, 'Not found');
  }
  const id = String(deviceId || 'BAG-DEMO').trim().toUpperCase().slice(0, 30);
  const secret = crypto.randomBytes(24).toString('hex');
  await Device.findOneAndUpdate(
    { deviceId: id },
    { deviceId: id, secretHash: hashSecret(secret) },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return { deviceId: id, secret };
};

/**
 * Called by the device when it wants to show a login QR.
 * Replaces any older pending QR, so only the newest code on screen works.
 */
export const createPairing = async (device, { force = false } = {}) => {
  const active = await ShoppingSession.findOne({ bagId: device.deviceId, status: 'active' });
  if (active) {
    if (!force) {
      throw new ApiError(409, 'This bag already has an active shopping session');
    }
    await endSession(active, 'abandoned', 'bag_reset'); // physical reset on the device
  }

  await PairingToken.updateMany(
    { deviceId: device.deviceId, status: 'pending' },
    { status: 'expired' }
  );

  // Short (64-bit, one-time, 2-minute) token keeps the QR small enough for a 0.96" OLED.
  const token = crypto.randomBytes(8).toString('base64url');
  const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);
  await PairingToken.create({ token, deviceId: device.deviceId, expiresAt });

  device.status = 'pairing';
  await device.save({ validateBeforeSave: false });

  const base = getPublicAppUrl();
  return {
    token,
    expiresAt,
    expiresInSec: PAIRING_TTL_MS / 1000,
    qrUrl: `${base}/pair?t=${token}`
  };
};

/**
 * Polling endpoint for hardware that cannot hold a websocket open.
 */
export const getPairingStatus = async (device, token) => {
  const pairing = await PairingToken.findOne({ token, deviceId: device.deviceId }).populate('user', 'name');
  if (!pairing) throw new ApiError(404, 'Pairing not found');

  if (pairing.status === 'pending' && pairing.expiresAt < new Date()) {
    pairing.status = 'expired';
    await pairing.save();
  }

  return {
    status: pairing.status,
    userName: pairing.user?.name || null,
    sessionId: pairing.session || null
  };
};

/**
 * Called by the customer's phone after scanning the QR.
 * Atomically claims the token (so it can only ever be used once),
 * starts the shopping session, and notifies the device live.
 */
export const claimPairing = async (user, token) => {
  if (!token) throw new ApiError(400, 'Pairing token is required');

  const pairing = await PairingToken.findOneAndUpdate(
    { token, status: 'pending', expiresAt: { $gt: new Date() } },
    { status: 'claimed', user: user._id },
    { new: true }
  );
  if (!pairing) {
    throw new ApiError(410, 'This QR code has expired or was already used. Scan the new code on the bag.');
  }

  const session = await startSession(user._id, pairing.deviceId);
  pairing.session = session._id;
  await pairing.save();

  await Device.updateOne({ deviceId: pairing.deviceId }, { status: 'in-use' });

  const wallet = await getOrCreateWallet(user._id);

  try {
    getIO().to(`pair:${token}`).emit('pair_success', {
      deviceId: pairing.deviceId,
      userName: user.name,
      sessionId: session._id,
      balance: wallet.balance
    });
  } catch (err) {
    console.error('Socket emission failed:', err.message);
  }

  return { session, bagId: pairing.deviceId };
};

/**
 * Abandons sessions with no activity for `idleMinutes` and frees their bags,
 * so a bag walked out of the store with a stale session does not stay locked.
 */
export const expireIdleSessions = async (idleMinutes = 30) => {
  const cutoff = new Date(Date.now() - idleMinutes * 60 * 1000);
  const stale = await ShoppingSession.find({ status: 'active', updatedAt: { $lt: cutoff } });
  for (const session of stale) {
    await endSession(session, 'abandoned', 'idle_timeout');
  }
  return stale.length;
};

/**
 * What the device should be showing right now. Lets firmware recover after a
 * reboot or a missed socket event: 'idle' | 'pairing' | 'in-use'.
 */
export const getDeviceState = async (device) => {
  const session = await ShoppingSession.findOne({ bagId: device.deviceId, status: 'active' }).populate('user', 'name');
  if (!session) {
    return { state: 'idle', session: null };
  }
  const wallet = await getOrCreateWallet(session.user._id);
  return {
    state: 'in-use',
    session: {
      sessionId: session._id,
      userName: session.user.name,
      itemCount: session.items.length,
      subtotal: session.totalAmount,
      balance: wallet.balance
    }
  };
};

/**
 * Shopper logs off the bag without buying. Refused while items are in the bag,
 * so a shopper cannot walk away from unpaid goods by ending the session.
 */
export const logoffSession = async (user) => {
  const session = await ShoppingSession.findOne({ user: user._id, status: 'active' });
  if (!session) throw new ApiError(404, 'You have no active bag session');
  if (session.items.length > 0) {
    throw new ApiError(409, 'Remove the items from the bag or check out before logging off');
  }
  await endSession(session, 'abandoned', 'shopper_logout');
  return { bagId: session.bagId };
};
