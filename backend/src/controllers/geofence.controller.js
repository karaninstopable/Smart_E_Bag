import asyncHandler from '../utils/asyncHandler.js';
import ApiResponse from '../utils/ApiResponse.js';
import * as geofenceService from '../services/geofence.service.js';

export const handleStoreExit = asyncHandler(async (req, res) => {
  const { bagId, latitude, longitude } = req.body;

  if (!bagId) {
    return res.status(400).json(new ApiResponse(400, null, 'bagId is required'));
  }

  const result = await geofenceService.processStoreExit(
    req.user._id,
    bagId,
    Number(latitude || 12.9716),
    Number(longitude || 77.5946)
  );

  res.status(200).json(new ApiResponse(200, result, 'Store exit geofence processed'));
});

export const getStoreLocation = asyncHandler(async (req, res) => {
  res.status(200).json(new ApiResponse(200, geofenceService.STORE_LOCATION, 'Store geofence coordinates loaded'));
});
