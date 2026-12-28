import asyncHandler from '../utils/asyncHandler.js';
import ApiResponse from '../utils/ApiResponse.js';
import { ShoppingSession } from '../models/ShoppingSession.model.js';
import * as rfidService from '../services/rfid.service.js';

/**
 * @desc    Process an RFID tag scan from IoT Hardware
 * @route   POST /api/rfid/scan
 * @access  Device (x-device-id + x-device-secret headers)
 */
export const scanTag = asyncHandler(async (req, res) => {
    const { rfidTag } = req.body;

    if (!rfidTag) {
        return res.status(400).json(new ApiResponse(400, null, 'rfidTag is required'));
    }

    // The bag is identified by its authenticated device, never by the request body.
    const result = await rfidService.processRfidScan(req.device.deviceId, rfidTag);

    res.status(200).json(new ApiResponse(200, result, `Item successfully ${result.action}`));
});

/**
 * @desc    Demo helper: a logged-in customer simulates a scan on their own bag
 * @route   POST /api/rfid/simulate-scan
 * @access  Private
 */
export const simulateScan = asyncHandler(async (req, res) => {
    const { rfidTag } = req.body;
    if (!rfidTag) {
        return res.status(400).json(new ApiResponse(400, null, 'rfidTag is required'));
    }

    const session = await ShoppingSession.findOne({ user: req.user._id, status: 'active' });
    if (!session) {
        return res.status(404).json(new ApiResponse(404, null, 'You have no active bag. Scan the QR on a bag first.'));
    }

    const result = await rfidService.processRfidScan(session.bagId, rfidTag);
    res.status(200).json(new ApiResponse(200, result, `Item successfully ${result.action}`));
});

/**
 * @desc    Current active bag session + wallet totals (null if none)
 * @route   GET /api/rfid/active-session
 * @access  Private
 */
export const getActiveSession = asyncHandler(async (req, res) => {
    const result = await rfidService.getActiveSession(req.user._id);
    res.status(200).json(new ApiResponse(200, result, result ? 'Active session found' : 'No active session'));
});

/**
 * @desc    Start a new shopping session by linking user to bag
 * @route   POST /api/rfid/start-session
 * @access  Private
 */
export const startSession = asyncHandler(async (req, res) => {
    const { bagId } = req.body;

    // Typing a bag ID bypasses the bag's one-time QR, so it exists for local
    // testing only. Real sessions start by scanning the QR (POST /devices/pair).
    if (process.env.DEV_LOGIN !== 'true' || process.env.NODE_ENV === 'production') {
        return res.status(403).json(new ApiResponse(403, null, 'Scan the QR code on the bag to start shopping'));
    }

    if (!bagId) {
        return res.status(400).json(new ApiResponse(400, null, 'bagId is required'));
    }

    const inUse = await ShoppingSession.findOne({ bagId, status: 'active', user: { $ne: req.user._id } });
    if (inUse) {
        return res.status(409).json(new ApiResponse(409, null, 'This bag is in use by another shopper'));
    }

    const session = await rfidService.startSession(req.user._id, bagId);

    res.status(201).json(new ApiResponse(201, session, 'Shopping session started'));
});
