import { Router } from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import { deviceAuth } from '../middleware/deviceAuth.middleware.js';
import {
  registerDevice,
  createPairing,
  getPairingStatus,
  claimPairing,
  getDeviceState,
  devBootstrapDevice,
  logoffSession
} from '../controllers/device.controller.js';

const router = Router();

// Admin registers a physical bag
router.post('/', protect, authorize('admin'), registerDevice);

// DEV ONLY: demo bag credentials for the on-screen simulator
router.post('/dev-bootstrap', devBootstrapDevice);

// Hardware endpoints (secret-key authenticated)
router.post('/pairing', deviceAuth, createPairing);
router.get('/pairing/:token', deviceAuth, getPairingStatus);
router.get('/state', deviceAuth, getDeviceState);

// Customer phone scans the QR and claims it
router.post('/pair', protect, claimPairing);
router.post('/logoff', protect, logoffSession);

export default router;
