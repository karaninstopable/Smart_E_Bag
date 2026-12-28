import { Router } from 'express';
import { getAnalytics, getLiveSessions, getSalesSummary, getAllOrders, downloadOrderInvoice } from '../controllers/admin.controller.js';
import { protect, authorize } from '../middleware/auth.middleware.js';

const router = Router();

// Protected for Admin and Employee roles
router.use(protect);
router.use(authorize('admin', 'employee'));

router.get('/analytics', getAnalytics);
router.get('/sessions', getLiveSessions);
router.get('/sales-summary', getSalesSummary);
router.get('/orders', getAllOrders);
router.get('/orders/:id/invoice', downloadOrderInvoice);

export default router;
