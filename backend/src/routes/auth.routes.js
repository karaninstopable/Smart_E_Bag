import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  refreshToken,
  logout,
  getMe,
  sendPhoneOTP,
  verifyPhoneOTP,
  sendEmailOTP,
  verifyEmailOTP,
  devLogin
} from '../controllers/auth.controller.js';
import { protect } from '../middleware/auth.middleware.js';

const router = Router();

// Strict limiter on login endpoints to slow down brute-force attempts
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: 'Too many auth attempts, please try again later.' },
});

// Customer login (mobile OTP)
router.post('/send-phone-otp', authLimiter, sendPhoneOTP);
router.post('/verify-phone-otp', authLimiter, verifyPhoneOTP);

// Shop owner login (email OTP)
router.post('/send-email-otp', authLimiter, sendEmailOTP);
router.post('/verify-email-otp', authLimiter, verifyEmailOTP);

// DEV ONLY: phone quick login without OTP (needs DEV_LOGIN=true)
router.post('/dev-login', authLimiter, devLogin);

router.post('/refresh-token', refreshToken);
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);

export default router;
