import { Router } from 'express';
import { checkout, getOrders, getOrder, downloadInvoice, createCardOrder, verifyCardPayment, cancelCardPayment } from '../controllers/checkout.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();

router.use(protect);

router.post('/process', checkout); // option 1: pay from the wallet
router.post('/razorpay/order', createCardOrder); // option 2: pay with Razorpay
router.post('/razorpay/verify', verifyCardPayment);
router.post('/razorpay/cancel', cancelCardPayment);
router.get('/orders', getOrders);
router.get('/orders/:id', getOrder);
router.get('/orders/:id/invoice', downloadInvoice);

export default router;
