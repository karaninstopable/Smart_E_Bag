import { Router } from 'express';
import { scanTag, simulateScan, startSession, getActiveSession } from '../controllers/rfid.controller.js';
import { deviceAuth } from '../middleware/deviceAuth.middleware.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();

// Hardware endpoint, authenticated with the bag's device secret.
// Receives the payload: { rfidTag: "TAG456" } - the bag comes from the headers.
router.post('/scan', deviceAuth, scanTag);

// Demo/testing: customer simulates a scan on their own active bag
router.post('/simulate-scan', protect, simulateScan);

// Phone restores its live cart + wallet after scanning the bag QR
router.get('/active-session', protect, getActiveSession);

// Customer endpoint to link their account to a bag's QR code
router.post('/start-session', protect, startSession);

export default router;
