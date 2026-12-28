import crypto from 'crypto';
import { Device } from '../models/Device.model.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

export const hashSecret = (secret) =>
  crypto.createHash('sha256').update(String(secret)).digest('hex');

// Authenticates IoT hardware via headers:
//   x-device-id: BAG-101
//   x-device-secret: <secret issued when the device was registered>
export const deviceAuth = asyncHandler(async (req, res, next) => {
  const deviceId = String(req.headers['x-device-id'] || '').trim().toUpperCase();
  const secret = req.headers['x-device-secret'];

  if (!deviceId || !secret) {
    throw new ApiError(401, 'Device credentials required');
  }

  const device = await Device.findOne({ deviceId }).select('+secretHash');
  const given = Buffer.from(hashSecret(secret), 'hex');
  const stored = device ? Buffer.from(device.secretHash, 'hex') : Buffer.alloc(given.length);

  if (!device || !crypto.timingSafeEqual(given, stored)) {
    throw new ApiError(401, 'Invalid device credentials');
  }

  device.lastSeenAt = new Date();
  await device.save({ validateBeforeSave: false });

  req.device = device;
  next();
});
