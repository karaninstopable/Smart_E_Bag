import { Router } from 'express';
import { getWallet, topUp, getTransactions, createRazorpayOrder, verifyRazorpayPayment, razorpayWebhook } from '../controllers/wallet.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();

// Razorpay calls this server-to-server, so it is NOT behind login; it is authenticated
// by the HMAC signature instead. app.js mounts a raw-body parser for this path.
router.post('/razorpay/webhook', razorpayWebhook);

// Protect all other wallet routes
router.use(protect);

router.get('/', getWallet);
router.post('/topup', topUp);
router.post('/razorpay/order', createRazorpayOrder);
router.post('/razorpay/verify', verifyRazorpayPayment);
router.get('/transactions', getTransactions);

export default router;
