import { User } from '../models/User.model.js';
import ApiError from '../utils/ApiError.js';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

/**
 * Generates an access token for a user.
 * WHY: We use short-lived access tokens for securing API endpoints.
 * It contains the user's ID and role for quick authorization checks without hitting the DB.
 */
export const generateAccessToken = (userId, role) => {
  return jwt.sign(
    { id: userId, role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

/**
 * Generates a refresh token for a user.
 * WHY: Refresh tokens are long-lived and used to obtain new access tokens.
 * We use a derived secret to isolate it from access token validation.
 */
export const generateRefreshToken = (userId) => {
  return jwt.sign(
    { id: userId, type: 'refresh' },
    process.env.JWT_SECRET + '_REFRESH',
    { expiresIn: '30d' }
  );
};

/**
 * Sets auth cookies in the response.
 * WHY: HttpOnly cookies prevent XSS attacks from stealing tokens.
 * We set separate paths and lifespans for security and optimization.
 */
export const setTokenCookies = (res, accessToken, refreshToken) => {
  const isProd = process.env.NODE_ENV === 'production';
  
  // Access token cookie
  res.cookie('accessToken', accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
    maxAge: (process.env.JWT_COOKIE_EXPIRES_DAYS || 7) * 24 * 60 * 60 * 1000 // Convert days to ms
  });

  // Refresh token cookie
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
    path: '/api/auth/refresh', // Only sent to refresh endpoint to minimize exposure
    maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days in ms
  });
};

/**
 * Refreshes an access token using a valid refresh token.
 * WHY: Implements token rotation. When access token expires, client uses refresh token to get a new pair.
 * The old refresh token is invalidated to prevent replay attacks.
 */
export const refreshAccessToken = async (oldRefreshToken) => {
  if (!oldRefreshToken) {
    throw new ApiError(401, 'No refresh token provided');
  }

  let decoded;
  try {
    // Verify the JWT signature and expiration
    decoded = jwt.verify(oldRefreshToken, process.env.JWT_SECRET + '_REFRESH');
  } catch (err) {
    throw new ApiError(401, 'Invalid or expired refresh token');
  }

  // Find user and get their stored hashed refresh token
  const user = await User.findById(decoded.id).select('+refreshToken');
  if (!user || !user.refreshToken) {
    throw new ApiError(401, 'Invalid refresh token');
  }

  // Hash the incoming token to compare with the DB hash
  const incomingHash = crypto.createHash('sha256').update(oldRefreshToken).digest('hex');
  if (incomingHash !== user.refreshToken) {
    throw new ApiError(401, 'Invalid refresh token');
  }

  // Token rotation: Generate a new pair
  const accessToken = generateAccessToken(user._id, user.role);
  const refreshToken = generateRefreshToken(user._id);

  // Save the new refresh token hash
  user.refreshToken = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await user.save({ validateBeforeSave: false });

  return { accessToken, refreshToken };
};

/**
 * Logs out a user by invalidating their refresh token.
 * WHY: Prevents future token refreshes. Client is responsible for deleting the cookies.
 */
export const logoutUser = async (userId) => {
  const user = await User.findById(userId);
  if (user) {
    user.refreshToken = null;
    await user.save({ validateBeforeSave: false });
  }
};

import sendSMS from '../utils/smsSender.js';
import sendEmail, { generateOTPEmailTemplate } from '../utils/emailSender.js';

/**
 * Sends OTP to a customer's phone number.
 * Auto-creates customer user if not existing. Also sends email if email provided.
 */
/**
 * TEMPORARY demo mode: when DEMO_OTP is set (e.g. 123456) and NODE_ENV is not
 * production, no OTP is delivered and that fixed code is accepted for every
 * account. Remove DEMO_OTP from .env to switch back to real OTP delivery.
 */
export const getDemoOtp = () =>
  process.env.NODE_ENV !== 'production' && process.env.DEMO_OTP ? String(process.env.DEMO_OTP) : null;

const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const assertOtpCooldown = async (user) => {
  if (!user._id) return;
  const fresh = await User.findById(user._id).select('+otpSentAt');
  if (fresh?.otpSentAt && Date.now() - fresh.otpSentAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - fresh.otpSentAt.getTime())) / 1000);
    throw new ApiError(429, `Please wait ${wait}s before requesting another OTP`);
  }
};

export const sendPhoneOTP = async (phone, optionalEmail = '') => {
  if (!phone) {
    throw new ApiError(400, 'Phone number is required');
  }

  // Normalize phone number (strip whitespace)
  const cleanPhone = phone.trim();

  optionalEmail = (optionalEmail || '').trim().toLowerCase();
  if (optionalEmail) {
    // An email already tied to another account must not be re-pointed here
    const owner = await User.findOne({ email: optionalEmail });
    if (owner && owner.phone !== cleanPhone) {
      throw new ApiError(409, 'This email is already linked to another account. Use a different email or leave it blank.');
    }
  }

  // Find user by phone number or create new customer user
  let user = await User.findOne({ phone: cleanPhone });
  if (!user) {
    const formattedEmail = optionalEmail || `phone_${cleanPhone.replace(/[^0-9]/g, '')}@smartbag.com`;
    user = await User.create({
      name: `Customer (${cleanPhone.slice(-4)})`,
      email: formattedEmail,
      phone: cleanPhone,
      password: 'PhoneCustomerDefaultPassword123!',
      role: 'customer',
      isPhoneVerified: false,
      authProvider: 'local'
    });
  } else if (optionalEmail && user.email !== optionalEmail) {
    user.email = optionalEmail;
  }

  if (getDemoOtp()) {
    return { phone: cleanPhone, email: user.email, smsDelivered: false, emailDelivered: false, demo: true };
  }

  await assertOtpCooldown(user);

  // Generate 6-digit OTP
  const otp = user.generateOTP();
  await user.save({ validateBeforeSave: false });

  // 1. Send SMS via SMS gateway/simulator
  const smsResult = await sendSMS({ phone: cleanPhone, otp });

  // 2. If user has a real email attached, also send to Email Inbox!
  let emailDelivered = false;
  if (user.email && !user.email.startsWith('phone_')) {
    try {
      const mail = await sendEmail({
        to: user.email,
        subject: 'Your Smart E-Bag Phone OTP Code',
        html: generateOTPEmailTemplate(user.name, otp)
      });
      emailDelivered = !mail?.previewUrl; // Ethereal preview = not a real inbox
    } catch (e) {
      console.log('Email delivery note:', e.message);
    }
  }

  return { phone: cleanPhone, email: user.email, smsDelivered: !!smsResult?.success, emailDelivered };
};


/**
 * DEVELOPMENT ONLY: logs a customer in by phone number without an OTP, so the
 * QR flow can be tested before SMS/email delivery is configured.
 * Disabled unless DEV_LOGIN=true and NODE_ENV is not production.
 * REMOVE once OTP delivery works.
 */
export const devLoginByPhone = async (phone) => {
  if (process.env.DEV_LOGIN !== 'true' || process.env.NODE_ENV === 'production') {
    throw new ApiError(404, 'Not found');
  }
  const cleanPhone = String(phone || '').replace(/[^0-9]/g, '').slice(-10);
  if (cleanPhone.length !== 10) {
    throw new ApiError(400, 'Enter a valid 10-digit mobile number');
  }

  let user = await User.findOne({ phone: cleanPhone }).select('+refreshToken');
  if (!user) {
    user = await User.create({
      name: `Customer (${cleanPhone.slice(-4)})`,
      email: `phone_${cleanPhone}@smartbag.com`,
      phone: cleanPhone,
      password: crypto.randomBytes(16).toString('hex'),
      role: 'customer',
      isPhoneVerified: false,
      authProvider: 'local'
    });
  }
  if (user.role !== 'customer') {
    throw new ApiError(403, 'Quick login is for customer accounts only');
  }

  user.lastLogin = Date.now();
  const accessToken = generateAccessToken(user._id, user.role);
  const refreshToken = generateRefreshToken(user._id);
  user.refreshToken = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await user.save({ validateBeforeSave: false });

  const safeUser = { _id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role };
  return { user: safeUser, accessToken, refreshToken };
};

/**
 * Verifies Phone OTP and logs in customer.
 */
export const verifyPhoneOTP = async (phone, otp) => {
  if (!phone || !otp) {
    throw new ApiError(400, 'Phone number and OTP are required');
  }

  const cleanPhone = phone.trim();
  const user = await User.findOne({ phone: cleanPhone }).select('+otp +otpExpiry +otpAttempts +otpSentAt +refreshToken');

  if (!user) {
    throw new ApiError(404, 'User with this phone number not found');
  }

  // Verify OTP (fixed code in demo mode)
  const demo = getDemoOtp();
  const isValid = demo ? String(otp) === demo : user.verifyOTP(otp);
  if (!isValid) {
    await user.save({ validateBeforeSave: false }); // persist attempt count
    throw new ApiError(400, 'Invalid or expired OTP');
  }

  user.isPhoneVerified = true;
  user.lastLogin = Date.now();

  const accessToken = generateAccessToken(user._id, user.role);
  const refreshToken = generateRefreshToken(user._id);

  user.refreshToken = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await user.save({ validateBeforeSave: false });

  const safeUser = {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isPhoneVerified: true
  };

  return { user: safeUser, accessToken, refreshToken };
};

/**
 * Sends OTP to Admin / Inventory Manager email.
 * Auto-creates account with requested role if not existing.
 */
export const sendEmailOTP = async (email) => {
  if (!email) {
    throw new ApiError(400, 'Email address is required');
  }
  // There is one shop-owner login: new accounts are created as 'admin'.
  const role = 'admin';

  const cleanEmail = email.trim().toLowerCase();
  // Hosted site: only the listed owner emails may use the shop login
  const allowed = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((e) => e.trim());
  if (process.env.NODE_ENV === 'production' && !allowed.includes(cleanEmail)) {
    throw new ApiError(403, 'This email is not authorised for shop login');
  }
  let user = await User.findOne({ email: cleanEmail });

  if (!user) {
    user = await User.create({
      name: 'Shop Owner',
      email: cleanEmail,
      password: 'DefaultAdminPassword123!',
      role: role || 'admin',
      isEmailVerified: false,
      authProvider: 'local'
    });
  }

  if (user.role === 'customer') {
    throw new ApiError(403, 'This email belongs to a customer account. Customers log in with their mobile number.');
  }

  if (getDemoOtp()) {
    return { email: cleanEmail, role: user.role, demo: true };
  }

  // Generate OTP
  await assertOtpCooldown(user);
  const otp = user.generateOTP();
  await user.save({ validateBeforeSave: false });

  console.log(`\n========================================`);
  console.log(`📧 [EMAIL OTP SENDER]`);
  console.log(`========================================\n`);

  return { email: cleanEmail, role: user.role, otp };
};

/**
 * Verifies Email OTP for Admin / Inventory Manager and logs in.
 */
export const verifyEmailOTP = async (email, otp) => {
  if (!email || !otp) {
    throw new ApiError(400, 'Email and OTP are required');
  }

  const cleanEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: cleanEmail }).select('+otp +otpExpiry +otpAttempts +otpSentAt +refreshToken');

  if (!user) {
    throw new ApiError(404, 'User with this email not found');
  }
  if (user.role === 'customer') {
    throw new ApiError(403, 'Customers log in with their mobile number');
  }

  const demo = getDemoOtp();
  const isValid = demo ? String(otp) === demo : user.verifyOTP(otp);
  if (!isValid) {
    await user.save({ validateBeforeSave: false }); // persist attempt count
    throw new ApiError(400, 'Invalid or expired OTP');
  }

  user.isEmailVerified = true;
  user.lastLogin = Date.now();

  const accessToken = generateAccessToken(user._id, user.role);
  const refreshToken = generateRefreshToken(user._id);

  user.refreshToken = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await user.save({ validateBeforeSave: false });

  const safeUser = {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isEmailVerified: true
  };

  return { user: safeUser, accessToken, refreshToken };
};

