import { Router } from 'express';
import { handleStoreExit, getStoreLocation } from '../controllers/geofence.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();

router.use(protect);

router.post('/exit-gate', handleStoreExit);
router.get('/store-location', getStoreLocation);

export default router;
