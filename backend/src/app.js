import express from 'express';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';

import errorHandler, { notFound } from './middleware/errorHandler.js';
// Route imports — added module by module.
import authRoutes from './routes/auth.routes.js';
import productRoutes from './routes/product.routes.js';
import rfidRoutes from './routes/rfid.routes.js';
import walletRoutes from './routes/wallet.routes.js';
import checkoutRoutes from './routes/checkout.routes.js';
import adminRoutes from './routes/admin.routes.js';
import geofenceRoutes from './routes/geofence.routes.js';
import deviceRoutes from './routes/device.routes.js';

const app = express();

// ---- Security & parsing middleware ----
app.set('trust proxy', 1); // hosted behind a proxy: limit per visitor, not for everyone together
// CSP off so Razorpay checkout and web fonts load from the served app
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // lets the bank pop-up report back
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);
// Razorpay webhook needs the exact raw bytes to check its signature, so this MUST come before express.json
app.use('/api/wallet/razorpay/webhook', express.raw({ type: '*/*', limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Global rate limiter - protects auth/checkout endpoints from abuse.
// Individual routers can layer stricter limiters (e.g. login attempts).
const globalLimiter = rateLimit({
  windowMs: (Number(process.env.RATE_LIMIT_WINDOW_MIN) || 15) * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX) || 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api', globalLimiter);

// ---- Health check ----
app.get('/api/health', (req, res) => {
  res.status(200).json({ success: true, message: 'Smart E-Bag API is running' });
});

// ---- Feature routes (mounted here as each module is built) ----
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/rfid', rfidRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/checkout', checkoutRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/geofence', geofenceRoutes);
app.use('/api/devices', deviceRoutes);
// app.use('/api/cart', cartRoutes);
// app.use('/api/rfid', rfidRoutes);
// app.use('/api/wallet', walletRoutes);
// app.use('/api/orders', orderRoutes);
// app.use('/api/admin', adminRoutes);

// ---- Serve the built web app (hosted deployment) ----
const dist = fileURLToPath(new URL('../../frontend/dist', import.meta.url));
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { dotfiles: 'allow' })); // allows /.well-known/assetlinks.json
  app.get(/^\/(?!api|socket\.io).*/, (req, res) => res.sendFile(`${dist}/index.html`));
}

// ---- 404 + error handling (must stay last) ----
app.use(notFound);
app.use(errorHandler);

export default app;
