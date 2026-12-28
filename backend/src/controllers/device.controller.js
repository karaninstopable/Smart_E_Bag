import asyncHandler from '../utils/asyncHandler.js';
import ApiResponse from '../utils/ApiResponse.js';
import * as deviceService from '../services/device.service.js';

// POST /api/devices  (admin) - register a new bag, returns secret once
export const registerDevice = asyncHandler(async (req, res) => {
  const result = await deviceService.registerDevice(req.body.deviceId);
  res.status(201).json(new ApiResponse(201, result, 'Device registered. Save the secret now - it will not be shown again.'));
});

// GET /api/devices/state  (device) - what the screen should show (idle / in-use)
export const getDeviceState = asyncHandler(async (req, res) => {
  const result = await deviceService.getDeviceState(req.device);
  res.status(200).json(new ApiResponse(200, result));
});

// POST /api/devices/logoff  (customer) - leave the bag without buying
export const logoffSession = asyncHandler(async (req, res) => {
  const result = await deviceService.logoffSession(req.user);
  res.status(200).json(new ApiResponse(200, result, `Logged off from ${result.bagId}`));
});

// POST /api/devices/dev-bootstrap  (dev only) - demo bag credentials for /device-sim
export const devBootstrapDevice = asyncHandler(async (req, res) => {
  const result = await deviceService.devBootstrapDevice(req.body?.deviceId);
  res.status(200).json(new ApiResponse(200, result, 'Demo bag ready'));
});

// POST /api/devices/pairing  (device) - get a fresh login QR payload
export const createPairing = asyncHandler(async (req, res) => {
  const result = await deviceService.createPairing(req.device, { force: req.body?.force === true });
  res.status(201).json(new ApiResponse(201, result, 'Pairing QR created'));
});

// GET /api/devices/pairing/:token  (device) - poll whether the QR was scanned
export const getPairingStatus = asyncHandler(async (req, res) => {
  const result = await deviceService.getPairingStatus(req.device, req.params.token);
  res.status(200).json(new ApiResponse(200, result));
});

// POST /api/devices/pair  (customer) - phone claims the scanned QR
export const claimPairing = asyncHandler(async (req, res) => {
  const result = await deviceService.claimPairing(req.user, req.body.token);
  res.status(200).json(new ApiResponse(200, result, `Paired with bag ${result.bagId}`));
});
