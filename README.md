# Smart E-Bag — Module 1: Foundation & Architecture

> **New here? Read [`PROBLEM_STATEMENT.md`](PROBLEM_STATEMENT.md) first** - the idea, what is done, and the work plan. Hardware: [`HARDWARE_GUIDE.md`](HARDWARE_GUIDE.md).

## Quick start
Needs Node.js 20+ and a MongoDB (local, or an Atlas string in `backend/.env`).
```bash
cd backend && copy .env.example .env && npm install && npm run dev   # API :5000
cd frontend && npm install && npm run dev                            # app https://localhost:5173 (accept the certificate warning)
```
Log in at `/login`: Customer tab = any 10-digit phone, Shop Owner tab = any email, OTP `123456` (demo mode). Open `/device-sim` to see the bag QR. Never share `backend/.env`. `npm run seed` deletes ALL products: use `node src/scripts/addExtraProducts.js` on a shared database.

## What this module contains
The base skeleton for both the backend and frontend, wired end-to-end but
with no business logic yet — just the plumbing that every future module
(Auth, RFID, Cart, Wallet, Checkout, Dashboards) will build on top of.

## Folder structure

```
smart-ebag/
├── backend/
│   ├── src/
│   │   ├── config/         # DB connection, future third-party configs
│   │   ├── controllers/    # (empty - added per module)
│   │   ├── middleware/     # errorHandler, later: auth, rateLimiters
│   │   ├── models/         # (empty - added per module)
│   │   ├── routes/         # (empty - added per module)
│   │   ├── services/       # (empty - business logic per module)
│   │   ├── sockets/        # Socket.io server + room logic
│   │   ├── utils/          # logger, ApiError, ApiResponse, asyncHandler
│   │   ├── app.js          # Express app: middleware + route mounting
│   │   └── server.js       # entrypoint: connects DB, starts HTTP+socket server
│   ├── .env.example
│   └── package.json
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── common/       # shared UI (buttons, cards, modals)
    │   │   ├── customer/     # customer-facing components
    │   │   ├── admin/        # admin dashboard components
    │   │   └── employee/     # employee console components
    │   ├── pages/           # route-level views
    │   ├── layouts/         # shell layouts per role
    │   ├── hooks/            # reusable hooks (useAuth, useCart, useSocket...)
    │   ├── context/          # React context providers
    │   ├── services/         # apiClient.js, socketClient.js
    │   └── utils/
    ├── vite.config.js
    ├── tailwind.config.js
    └── package.json
```

## Design decisions

**Why this layered backend structure (routes → controllers → services → models)?**
Keeps each layer swappable. Controllers only handle req/res; services hold
business logic (so it's reusable from, say, the geofencing exit trigger AND
a manual employee override); models are pure Mongoose schemas. This is what
lets us build "module by module" without later modules stepping on earlier ones.

**Why `ApiError` / `ApiResponse` / `asyncHandler`?**
Every controller in every future module will follow the same pattern:
```js
export const getProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');
  res.status(200).json(new ApiResponse(200, product));
});
```
No repeated try/catch, no inconsistent response shapes across 14+ collections' worth of APIs.

**Why Socket.io rooms scoped to `session:<sessionId>`?**
A store has many concurrent shopping sessions. Broadcasting every RFID event
to every connected client would leak one customer's cart to another's screen.
Rooms keep live updates private to the session (and to employees who've
opted into monitoring it — added in the RFID module).

**Why rate limiting at the app level in Module 1?**
Security is listed as a first-class requirement, and it's much easier to
verify it's active for every route from day one than to retrofit it after
20+ endpoints exist.

## How to run

Backend:
```bash
cd backend
cp .env.example .env   # fill in MONGO_URI at minimum
npm install
npm run dev             # nodemon, http://localhost:5000
```

Frontend:
```bash
cd frontend
npm install
npm run dev             # http://localhost:5173
```

Health check: `GET http://localhost:5000/api/health` → `{ success: true, message: "Smart E-Bag API is running" }`

## Testing this module
- Start MongoDB Atlas (or local `mongod`), set `MONGO_URI`, run `npm run dev` — you should see
  `MongoDB connected: ...` and `Smart E-Bag API listening on port 5000` in the logs.
- Hit `/api/health` — confirms Express + middleware chain works.
- Open two browser tabs to the frontend once Socket.io is exercised in Module 4 (RFID) — for now,
  `connectSocket()` is wired but unused until there's an event to emit.

## Database collections (planned, not yet created)
`Users`, `Products`, `RFIDTags`, `ShoppingSessions`, `Cart`, `Orders`, `Invoices`,
`Wallets`, `Transactions`, `Notifications`, `Inventory`, `Coupons`, `Offers`.
These get added incrementally starting with `Users` in Module 2 (Auth).

---

## Module 2: Authentication (Completed)

### What was added

**Backend (8 new files):**
- `models/User.model.js` — Mongoose schema with bcrypt hashing, OTP generation/verification, role enum, phone/email validation
- `services/auth.service.js` — Pure business logic: register, login, Google OAuth, JWT issuing, refresh token rotation, OTP verification
- `controllers/auth.controller.js` — Thin request/response layer delegating to auth service
- `routes/auth.routes.js` — 8 endpoints with strict auth rate limiter (10 req/15 min)
- `middleware/auth.middleware.js` — `protect` (JWT guard), `authorize(...roles)` (role gate), `optionalAuth` (guest-friendly)
- `utils/emailSender.js` — Nodemailer wrapper with dev mock mode + OTP HTML template

**Frontend (11 new files):**
- `services/authService.js` — API call functions for all auth endpoints
- `context/AuthContext.jsx` — Auth state management (user, tokens, session persistence via cookies)
- `pages/LoginPage.jsx` — Email/password + Google sign-in, animated card layout
- `pages/HomePage.jsx` — Welcome dashboard placeholder
- `pages/NotFoundPage.jsx` — 404 page
- `layouts/AuthLayout.jsx` — Centered layout for auth pages
- `layouts/MainLayout.jsx` — Navbar + content layout for authenticated pages
- `components/common/LoadingSpinner.jsx` — Reusable animated spinner
- `components/common/ProtectedRoute.jsx` — Route guard with role-based access

**Modified files:**
- `app.js` — Auth routes imported and mounted at `/api/auth`
- `main.jsx`, `App.jsx`, `index.html`, `index.css` — Frontend entry point wired up

### API Endpoints

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| POST | `/api/auth/refresh-token` | Public | Rotate refresh token |
| POST | `/api/auth/logout` | Private | Clear session |
| GET | `/api/auth/me` | Private | Get current user profile |

---

## Module 3: Product Catalog & Inventory (Completed)

### What was added

**Backend (4 new files):**
- `models/Product.model.js` — Mongoose schema for products, including price, stock tracking, images, categories, and RFID tags support.
- `services/product.service.js` — Business logic for CRUD, filtering (price, category), searching, and pagination.
- `controllers/product.controller.js` — Request/response handlers for product operations.
- `routes/product.routes.js` — Public routes for fetching products, and role-based (admin/employee) protected routes for creation, updates, and deletion.

**Frontend (3 new files):**
- `services/productService.js` — API client for product endpoints.
- `components/customer/ProductCard.jsx` — Beautiful, reusable product card component displaying image, name, brand, price, and add-to-cart button.
- `pages/ProductsPage.jsx` — Customer-facing catalog page with search bar, category filters, and smooth loading states.

**Modified files:**
- `app.js` — Mounted the `/api/products` route.
- `App.jsx` — Added the `/products` frontend route.

### API Endpoints

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/products` | Public | Get all products (with search/filter/pagination) |
| GET | `/api/products/:id` | Public | Get a single product by ID |
| POST | `/api/products` | Admin/Employee | Create a new product |
| PUT | `/api/products/:id` | Admin/Employee | Update a product |
| DELETE | `/api/products/:id` | Admin | Delete a product |

---

## Module 4: RFID & Smart Bag Integration (Completed)

### What was added

**Backend (4 new/updated files):**
- `models/ShoppingSession.model.js` — Mongoose schema tracking active bag sessions, scanned items, and total amount.
- `services/rfid.service.js` — Business logic processing RFID hardware scans, tag-to-product mapping, item addition/removal, and Socket.io room broadcasting (`session:<bagId>`).
- `controllers/rfid.controller.js` — Hardware endpoint handler for tag scanning & customer session initialization.
- `routes/rfid.routes.js` — Mounted at `/api/rfid`.

**Frontend (2 new/updated files):**
- `pages/SmartBagPage.jsx` — Real-time live cart UI (`/bag`) listening to Socket.io `cart_update` events.
- `layouts/MainLayout.jsx` — Updated header navbar to include direct links for Home, Products Catalog, and Smart Bag.

### API Endpoints

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| POST | `/api/rfid/scan` | Public (IoT HW) | Process RFID tag scan (adds/removes product live) |
| POST | `/api/rfid/start-session` | Private | Link user account to a physical bag ID |

---

## Module 5: Digital Wallet & Payments (Completed)

### What was added

**Backend (4 new files):**
- `models/Wallet.model.js` — User digital wallet schema ($500 starting bonus for quick testing).
- `models/Transaction.model.js` — Ledger tracking deposits, autonomous checkout purchases, and refunds.
- `services/wallet.service.js` — Business logic for balance retrieval, top-ups, and auto-deductions.
- `controllers/wallet.controller.js` & `routes/wallet.routes.js` — Mounted at `/api/wallet`.

**Frontend (2 new files):**
- `services/walletService.js` — API client for wallet top-ups & ledger.
- `pages/WalletPage.jsx` — Wallet dashboard UI (`/wallet`) with balance card, quick deposit buttons, and transaction history.

### API Endpoints

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/wallet` | Private | Fetch or initialize user digital wallet |
| POST | `/api/wallet/topup` | Private | Top up wallet balance |
| GET | `/api/wallet/transactions` | Private | Fetch user transaction ledger |

---

## Module 6: Autonomous Checkout, Orders & Invoices (Completed)

### What was added

**Backend (5 new files):**
- `models/Order.model.js` — Schema recording completed smart bag orders and items.
- `models/Invoice.model.js` — Tax invoice schema with itemized receipt details.
- `services/checkout.service.js` — Autonomous checkout logic: calculates totals (5% tax), auto-charges Digital Wallet, deducts inventory stock, marks session completed, and emits `checkout_success` over Socket.io.
- `controllers/checkout.controller.js` & `routes/checkout.routes.js` — Mounted at `/api/checkout`.

**Frontend (3 new/updated files):**
- `services/checkoutService.js` — API client for checkout and orders.
- `pages/SmartBagPage.jsx` — Integrated "Proceed to Autonomous Checkout" with instant receipt popup modal.
- `pages/OrdersPage.jsx` — Customer order history and tax invoice viewer (`/orders`).

### API Endpoints

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| POST | `/api/checkout/process` | Private | Complete autonomous wallet checkout for linked bag |
| GET | `/api/checkout/orders` | Private | List all past user orders |
| GET | `/api/checkout/orders/:id` | Private | Get detailed order & invoice breakdown |

---

## Module 7: Admin Store Console & Live Monitoring (Completed)

### What was added

**Backend (3 new files):**
- `services/admin.service.js` — Store analytics (revenue, order counts, active bag sessions, catalog count) & active session monitoring.
- `controllers/admin.controller.js` & `routes/admin.routes.js` — Mounted at `/api/admin` (role-gated for Admin & Employee roles).

**Frontend (2 new files):**
- `services/adminService.js` — API client for admin analytics & live sessions.
- `pages/AdminDashboardPage.jsx` — Manager console (`/admin`) displaying store revenue metrics and real-time smart bag monitoring table.

---

## Module 8: Session-based QR Login & Device Authentication (Completed)

Each clip-on bag shows a dynamic, one-time QR code. A logged-in phone that scans it is
instantly bound to that bag (account "mirrored" onto the bag) - no typing bag IDs.

### What was added

**Backend:**
- `models/Device.model.js` - a physical bag (`deviceId`, hashed secret, status, lastSeenAt).
- `models/PairingToken.model.js` - one-time QR token, valid 2 min, auto-deleted by a TTL index.
- `middleware/deviceAuth.middleware.js` - authenticates hardware via `x-device-id` / `x-device-secret` headers (hashed, constant-time compare).
- `services/device.service.js`, `controllers/device.controller.js`, `routes/device.routes.js` - mounted at `/api/devices`; also `expireIdleSessions` (sessions idle 30 min are abandoned, run every 5 min from `server.js`).
- `scripts/createDevice.js` - registers a bag and prints its secret once.
- `sockets/index.js` - new `pair:join` room so the device learns instantly when it is scanned.
- `/api/rfid/scan` is now device-authenticated (bag taken from the headers, not the body). New `/api/rfid/simulate-scan` lets a logged-in customer simulate a scan on their own bag.
- Scans return `totals` (`subtotal`, `tax`, `grandTotal`, `balance`) and broadcast them in `cart_update`. An item the wallet cannot cover (incl. 5% tax) is rejected with HTTP 402 and a `balance_low` event.

**Frontend:**
- `pages/PairPage.jsx` (`/pair?t=...`) - landing page the phone opens after scanning; protected, so a logged-out phone logs in first and is returned here (`LoginPage.jsx` now honours the redirect).
- `pages/DeviceSimulatorPage.jsx` (`/device-sim`) - software stand-in for the OLED: dynamic QR with countdown/auto-refresh, live total + balance after pairing, and "Scan" buttons that call the real device API.
- `vite.config.js` - dev server listens on the LAN and proxies `/socket.io` (websocket) so phones on the same Wi-Fi work.

### API Endpoints

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| POST | `/api/devices` | Admin | Register a bag, returns secret once |
| POST | `/api/devices/pairing` | Device | Get a fresh QR payload (`force:true` = physical reset) |
| GET | `/api/devices/pairing/:token` | Device | Poll whether the QR was scanned |
| POST | `/api/devices/pair` | Customer | Phone claims the scanned QR, starts the session |
| POST | `/api/rfid/scan` | Device | Tag scan; returns totals + balance |
| POST | `/api/rfid/simulate-scan` | Customer | Demo scan on own active bag |

### Config
`PUBLIC_APP_URL` in `backend/.env` is the base URL embedded in the QR (must be reachable from the phone, e.g. `http://<laptop-ip>:5173`).

### How to test
1. `cd backend && node src/scripts/createDevice.js BAG-101` (once) and note the secret.
2. Open `/device-sim`, enter the secret, click **Show login QR**.
3. Log in as a customer on a phone/another tab, scan the QR (or open the link under the simulator).
4. The phone opens the live cart and the simulator shows the total + balance; use **Scan Headphones/Bottle/Watch** to see both update live.

### In-app QR scanner (added after the first QR flow)
- `pages/ScanBagPage.jsx` (`/scan`, nav link **Scan Bag**, and a button on the Smart Bag page when no bag is linked): opens the phone camera (`html5-qrcode`), reads the bag's dynamic QR, claims the token via `POST /api/devices/pair` and opens the live cart. Also has a "paste the bag link" fallback.
- Phone browsers only allow camera access on HTTPS, so the Vite dev server now runs HTTPS with a self-signed certificate (`@vitejs/plugin-basic-ssl`). The phone shows a one-time certificate warning: tap *Advanced -> Proceed*. `PUBLIC_APP_URL` is therefore `https://<laptop-ip>:5173`.
- The phone's built-in camera app also works: scanning opens `/pair?t=...` directly.
- Requires an existing logged-in session (OTP login is OTP-only; delivery credentials still need to be configured).

### Temporary dev login (REMOVE once OTP delivery works)
Because OTP delivery (SMS/SMTP) is not configured yet, a development-only quick login exists so the QR flow can be tested on a phone:
- Backend: `POST /api/auth/dev-login { phone }` (customer accounts only). It returns 404 unless `DEV_LOGIN=true` in `backend/.env` and `NODE_ENV` is not `production`. Defaults to `false` in `.env.example`.
- Frontend: a dashed "Dev quick login (no OTP) - testing only" button on the Customer tab, rendered only by the Vite dev server (`import.meta.env.DEV`), never in a production build.
- To remove: delete `devLoginByPhone` (auth.service), `devLogin` (controller/route/authService.js/AuthContext), the button in `LoginPage.jsx`, and `DEV_LOGIN` from `.env`.

### Also changed in the OTP login
Dynamic OTP only: `crypto.randomInt` codes, hashed, 10 min expiry, max 5 wrong tries, 30 s resend cooldown, no universal `123456`, OTP never returned in API responses. Phone OTP goes via SMS (2Factor / Fast2SMS / Twilio) and/or email (Gmail SMTP); delivery failure returns an error. Needs `SMTP_USER`/`SMTP_PASS` and/or `TWOFACTOR_API_KEY` in `.env`.

### Scan-first phone experience (Oct 4, 2026)
- **Login lands on Scan**: customers go straight to `/scan` after login (or back to the bag link they scanned). A logged-in phone never re-enters an OTP - scanning the bag QR is enough.
- **Home** has a big "Scan your Smart E-Bag" button; **phones get a bottom tab bar** (Home / My Bag / **Scan** / Wallet / Orders) because the top nav links are hidden below `md`.
- **Bug fixed**: after a successful scan `/bag` used to show the blank "Connect your Smart Bag" form because nothing loaded the active session. New `GET /api/rfid/active-session` (customer) returns the live session with products plus `totals` (subtotal, tax, grandTotal, wallet balance); `SmartBagPage` loads it on mount and now shows the **wallet balance**, kept live via `cart_update`.

### Demo OTP mode (Oct 4, 2026) - TEMPORARY
- Set `DEMO_OTP=123456` in `backend/.env` (already set for now). While set (and `NODE_ENV` is not `production`), "Send OTP" delivers nothing and **every** customer / admin / inventory login accepts that code; the login page pre-fills it. Wrong codes are still rejected.
- **For the real-time demo**: delete the `DEMO_OTP` line and configure delivery (`TWOFACTOR_API_KEY` for SMS and/or `SMTP_USER`/`SMTP_PASS`) - the dynamic OTP code path is unchanged underneath. Also remove the dev-login button when done.
- Covers all email OTPs: admin/inventory login, **Verify Email Now** (previously this endpoint accepted any code - it now checks the code) and resend.
- Payment gateway (Razorpay) integration is deferred; wallet top-up is still simulated.

### Two logins only: Customer and Shop Owner (Oct 4, 2026)
- **Login page** now has two tabs: **Customer** (mobile OTP) and **Shop Owner (Inventory)** (email OTP). The separate Inventory/Admin tabs are gone.
- **Bug fixed**: the Inventory tab sent role `inventory`, which is not a valid role, so email login failed with "Validation failed". Email login now always creates/uses an `admin` (shop owner) account; an email that belongs to a customer account is refused (403).
- **Shop Dashboard** (`/inventory`, the owner's only page): tab 1 **Stock & RFID** (stock levels, add products), tab 2 **Sales, Profit & Loss** (real figures from completed orders over the last 30 days: revenue, cost of goods, payroll, expenses, net profit or **loss**, top sellers), tab 3 **Live Store** (active bags, revenue, exit-gate security alarms).
- New `GET /api/admin/sales-summary?days=30` (admin/employee). `Product.costPrice` is new and optional; products without it are costed at 70% of price and flagged "estimated". Payroll and expenses are still entered in the page (not saved to the database yet).
- **Ports**: the app runs only on **5173** (`strictPort` is on, so Vite errors instead of moving to 5174). API is on 5000.

### Session logout and bag reuse (Oct 4, 2026)
- **One shopper per session, then the bag is freed.** New `endSession()` (`device.service.js`) runs on checkout, empty exit, shopper log-off, 30-min idle timeout and forced bag reset: session closed, bag set `idle`, pending QR expired, and a `session_ended` Socket.io event sent. The device simulator (`/device-sim`) shows "Payment done. Thank you!" for 4 s and then a **new QR**; the phone drops out of the old bag. The next shopper scans that QR and gets their own wallet mirrored.
- New: `GET /api/devices/state` (device: idle / in-use + shopper summary, for firmware recovery/polling) and `POST /api/devices/logoff` (customer: leave an **empty** bag; refused with 409 while items are inside). SmartBagPage has a "Log off from this bag" link and a **Done** button on the receipt.
- **Security fixes**: checkout and the exit gate now only act on the caller's **own** session (previously any logged-in user could check out someone else's bag); `POST /api/rfid/start-session` (typing a bag ID, which bypassed the QR) is now dev-only (`DEV_LOGIN=true`) and can never take over a bag in use.

### Zero-setup bag screen for demos (Oct 4, 2026)
- Open **`https://localhost:5173/device-sim`** on the laptop (customers also get a **Show Bag QR (demo screen)** link in the top bar, dev server only). It registers a demo bag `BAG-DEMO` through `POST /api/devices/dev-bootstrap` (404 unless `DEV_LOGIN=true`; re-keys the demo bag each load), and immediately shows the login QR - this stands in for the clip-on's OLED. Scan it with the phone's app (**Scan** tab) or camera. After checkout it says thank you and shows a new QR by itself.
- The manual device ID / secret form is still there for testing a real registered bag.
- **New bag per shopper (demo)**: when a session ends, `/device-sim` immediately boots the next bag (`BAG-101` -> `BAG-102` -> ...) and shows its new QR at once, with a "previous shopper paid Rs X" line under it - like the next customer picking up a different clip-on. The phone's cart shows that bag number.

### Shared cloud database (Oct 4, 2026)
- The app now runs on **MongoDB Atlas** (cluster `smart-ebag`, database `smart_ebag`), set through `MONGO_URI` in `backend/.env` (never committed or zipped). Local data was copied with `node backend/src/scripts/copyDatabase.js <sourceUri> <targetUri>` (replaces target collections, keeps indexes).
- Atlas **Network Access** must allow every machine that connects (currently the owner's IP; add `0.0.0.0/0` for the team demo and remove it afterwards). Rotate the database password after the demo.

### Razorpay payment gateway for wallet top-ups (Oct 4, 2026)
- **Flow**: Wallet page -> `POST /api/wallet/razorpay/order {amount}` (creates a Razorpay order + a **pending** ledger entry) -> Razorpay checkout popup (UPI / card / net banking) -> `POST /api/wallet/razorpay/verify` -> the server checks the **HMAC signature** and only then credits the wallet. The amount always comes from our pending ledger entry, never from the browser.
- **Safe against**: forged or replayed payments (`gatewayPaymentId` is unique; only the first call that flips pending -> completed credits), another user claiming your order (verify is scoped to the logged-in user), double credit from webhook + callback.
- **Webhook backup** `POST /api/wallet/razorpay/webhook` (raw body, signature in `X-Razorpay-Signature`, secret `RAZORPAY_WEBHOOK_SECRET`) credits the wallet if the browser closes before `/verify`. To use it, add the webhook in Razorpay Dashboard > Webhooks (events `payment.captured`, `order.paid`) pointing at a **public** URL of the backend.
- **Security fix**: the old `POST /api/wallet/topup` let any logged-in user add unlimited free money. It is now disabled whenever Razorpay keys are set (and always in production).
- **Config** (`backend/.env`, never committed): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Currently **TEST mode** keys (`rzp_test_...`): no real money. Test payments: UPI id `success@razorpay` (no OTP; `failure@razorpay` tests a failed payment); or Indian (domestic) test card `4386 2894 0766 0153` (Visa) or `5267 3181 8797 5449` (Mastercard), any future expiry, any CVV. Do NOT use `4111 1111 1111 1111`: Razorpay treats it as an international card and this account accepts domestic cards only (error `international_transaction_not_allowed`), then press **Success** on Razorpay's fake bank page and follow its on-screen instructions. No real OTP SMS is sent in test mode, and the OTP step is Razorpay's/bank's, not our login OTP (`123456`).
- Limits: top-up Rs 10 - Rs 50,000. The fake bank pop-up (`PaymentGatewayModal.jsx`) was removed.
- Going live later: complete Razorpay KYC, swap in `rzp_live_` keys, set `NODE_ENV=production`, add the webhook.

### Two ways to pay at checkout (Oct 4, 2026)
The bag page now shows **Pay for this bag** with two options:
1. **Autonomous payment** - deducts the total (incl. 5% tax) from the Smart Wallet (`POST /api/checkout/process`). Disabled with a message if the wallet is too low.
2. **Pay with Razorpay** - UPI / card / net banking for exactly the bag's total; **the wallet is not used** (`POST /api/checkout/razorpay/order` -> popup -> `POST /api/checkout/razorpay/verify`; `.../cancel` if the popup is closed).
- Both end the same way (shared `finalizeOrder`): order + invoice (payment method `Smart Wallet` or `Razorpay`), stock reduced, session ended, bag freed, device shows a new QR.
- While a Razorpay payment is open the **cart is frozen** (`ShoppingSession.paymentLockedUntil`, 10 min): RFID scans get HTTP 409, so the amount paid always matches the bag. Cancelling the popup unfreezes it.
- Same safety as top-ups: server-side signature check, one payment completes one order (replay returns the existing order), webhook backup also finishes bag payments. The exit-gate auto-checkout still pays from the wallet.
- `Transaction` now has `session` and `order` links for these payments.

### PDF invoices (Oct 4, 2026)
- `GET /api/checkout/orders/:id/invoice` (logged-in owner of the order only; 404 for anyone else, 401 without login) returns the **tax invoice as a PDF** (`pdfkit`, `services/invoicePdf.service.js`): Smart E-Bag header, invoice and order numbers, customer, payment method (Smart Wallet / Razorpay), bag, items with RFID tags, subtotal, 5% tax, total, status.
- **Download PDF** button in the Orders > Receipt window, and a **PDF** button on the receipt shown right after paying at the bag. Amounts in the PDF are written "Rs" (standard PDF fonts have no rupee sign). The on-screen invoice now shows the rupee sign instead of `$`.

### Who sees which orders (Oct 4, 2026)
- **Customer**: `GET /api/checkout/orders` returns only that customer's own orders (filtered by the logged-in user; each shows its Bag ID). Opening or downloading someone else's order returns 404. Customers cannot call any `/api/admin/*` endpoint (403).
- **Shop owner**: new **All Orders** tab on the Shop Dashboard (`GET /api/admin/orders`): every purchase, with customer name/phone, bag, items, payment method, total, search box and a PDF invoice button per order (`GET /api/admin/orders/:id/invoice`).
- During testing everyone logged in with the **same pre-filled phone number**, so one account showed many orders. The login page no longer pre-fills a number; each person should log in with their own.

### Phone QR scanner hardening (Oct 4, 2026)
- `/scan` now sizes the scan box to the phone's view, uses the browser's native QR detector when available, falls back to picking a camera from the list when `facingMode` is rejected, and shows a specific message (permission denied / no camera / camera busy).
- **Photo fallback**: "Camera not working? Take a photo of the QR" reads the QR from a picture (`scanFile`); it works even when the live camera is blocked or the page is not https.
- Phone checklist: same Wi-Fi as the laptop; open `https://<laptop-ip>:5173` (not http); accept the certificate warning; allow the camera; the QR link uses `PUBLIC_APP_URL` in `backend/.env`, which must match the laptop's current IP; Windows firewall rule for TCP 5173.

### More demo products and insufficient-balance messages (Oct 4, 2026)
- **10 low-priced products (Rs 10 - Rs 90)** added: Ball Pen, Instant Noodles, Potato Chips, Mineral Water, Biscuit Pack, Soap Bar, Chocolate Bar, Fruit Juice, Notebook, Toothpaste (tags `TAG-PEN-013` ... `TAG-PASTE-015`, with cost prices). Defined in `backend/src/data/extraProducts.js`; included in `npm run seed`; add them to an existing database **without deleting anything** with `node backend/src/scripts/addExtraProducts.js` (safe to repeat).
- The scan-test buttons on `/device-sim` and on the Smart Bag page now list **every product** (cheapest first) instead of a fixed three.
- **Insufficient balance is now an error message**, like the green success messages: the phone shows a red "Insufficient wallet balance for X. Add Rs N to continue." (plus a spoken warning), the bag screen shows "INSUFFICIENT BALANCE: add Rs N" in red, and the item is not added. Tested with a Rs 50 wallet (Rs 20 item added; Rs 40 and Rs 4,999 items refused with `balance_low` events).

### One-tap test payments (Oct 4, 2026)
- With **test** keys (`rzp_test_...`) the Razorpay window opens with **UPI selected and `success@razorpay` pre-filled** (`testModePrefill` in `frontend/src/utils/loadRazorpay.js`), so a demo payment is a single tap with no Success/Failure page. Live keys get no prefill. The Success/Failure page for cards and net banking is Razorpay's own test screen and cannot be skipped from our code. To demo a failed payment, change the UPI id to `failure@razorpay`. Whether the wallet can cover a purchase is a separate check (red "Insufficient wallet balance" message); Razorpay test mode does not simulate a bank balance.

### Correction: UPI is not enabled on this Razorpay account (Oct 4, 2026)
- Razorpay's checkout configuration for our key shows `upi: false`; cards, net banking and wallets are enabled. So the **UPI option does not appear** in the payment window and `success@razorpay` cannot be used until UPI is activated (Razorpay Dashboard > Settings > Configuration > Payment Methods; it may require account activation).
- What works now in test mode: **Net Banking** (any bank > press Success on the test page; this has worked), **Wallet**, and **Indian test cards** (`4386 2894 0766 0153`; `4111...` is rejected as international). The payment window now opens on the Net Banking tab.
- Earlier README lines that recommend UPI `success@razorpay` apply only after UPI is enabled.

### QR address follows the laptop across networks (Oct 4, 2026)
- `PUBLIC_APP_URL=auto` (now the default in `.env.example`) makes the backend look up the laptop's **current Wi-Fi/LAN address on every new QR** (`backend/src/utils/networkAddress.js`), so moving between home Wi-Fi, college Wi-Fi and a phone hotspot needs **no editing and no restart**. It ignores virtual adapters (WSL, Hyper-V, VMware, VPN, Bluetooth, link-local). Set `PUBLIC_APP_URL=https://your-site` instead when hosted. Tested for home, `10.x` college, Android (`192.168.43.x`) and iPhone (`172.20.10.x`) hotspots, cable-only, a laptop hosting a Windows hotspot, and offline.
- `/device-sim` now prints **"Phone address: https://<ip>:5173"** under the QR: type that on the phone (once per network).
- On a new network: (1) open the address shown on `/device-sim` on the phone, (2) accept the certificate warning again (new address = new warning), (3) many college/guest Wi-Fi networks block devices from talking to each other ("client isolation"); if the phone cannot open the address, use a personal hotspot, (4) Atlas must allow the new network's public IP (keep `0.0.0.0/0` in Atlas Network Access for demos).

### Phone app redesign (Oct 6, 2026)
- **Each customer page fits one phone screen (390x844)**: Login, Home, Scan, My bag, Wallet, Orders, Products. Long lists (orders, products, wallet history) scroll inside their own box instead of making the page long; measured with headless Chrome at 390x844 (before: Home 1.8, My bag 2.2, Wallet 3.8, Orders 3.9, Products 6.8 screens).
- **One look**: deep-teal accent (`brand` palette in `tailwind.config.js`), slate neutrals, white cards, Inter font (loaded without blocking the page), plain background (the rainbow pattern and glowing blobs were removed), **no emojis** (lucide icons only, also removed from owner screens), short wording ("Add money", "Autonomous payment", "Pay with Razorpay").
- **New shell** (`layouts/MainLayout.jsx`): slim top bar with avatar + log out, bottom tab bar with a raised Scan button. Shared helpers in `src/utils/format.js` (`inr`, `shortDate`, ...) and `.card`, `.btn-primary`, `.btn-secondary`, `.label-xs` classes in `src/index.css`.
- **Home**: wallet balance + Add money, one big Scan button, shortcuts, 3-step "How it works" (removed the Account Role / Email Verification cards). **My bag**: bag total + wallet + budget bar, items, the two pay options, and a collapsed **Demo tools** section (scan simulator, walk-out). **Wallet**: clear labels, latest 4 activities with Show all; a Razorpay bag payment is shown as "Paid online" without a minus (the wallet is not touched). **Orders/invoice**: tap an order for a bottom-sheet invoice with Download PDF. **Login**: Customer / Shop owner tabs, optional email removed, WhatsApp/ODP leftovers removed, "Skip the code" only on the dev server.
- **Fixes found on the way**: product tiles no longer use a placeholder website for missing photos; the products list and the owner's stock list were limited to the first 10 products (now all); owner page title shortened.
- **After pulling this change, restart `npm run dev`** (the Tailwind colour config is only read at start-up).
- **Page colour (Oct 6, 2026)**: the app background is now a soft pastel lavender (`#eef0fb`, set in `frontend/src/index.css` for `body` and `.bg-smartbag-pattern`); cards stay white. To try another pastel, change those two values (for example `#e6f3ef` mint, `#fdf1ec` peach, `#eaf2fb` sky).

### Shop-owner screen fits phones (Oct 6, 2026)
- **Problem**: on a phone the owner dashboard was 9px wider than the screen (the 4-tab bar did not fit, so the page wobbled sideways) and the Net Monthly Loss figure was invisible (the card style overrode its dark gradient).
- **Fix**: tabs are a 2x2 grid on phones (one row on larger screens, one accent colour), stat cards are 2-3 across with smaller type, the Live tab no longer repeats the page title and buttons (`<AdminDashboardPage embedded />`), tables scroll inside their card, the All Orders table scrolls in its own box, amounts never wrap, and `.glass-card` now sets `background-color` only so gradient utilities work. Checked with headless Chrome at 360, 390 and 1366 px: no horizontal overflow on any tab.
- **All orders table on phones (Oct 6, 2026)**: compact layout that needs no sideways scrolling: one Customer cell (name + last 4 digits of the phone, date and bag), Qty, Total and a PDF button; the latest 8 orders show by default with **Show all N orders**, so the table fits one 390x844 screenshot. From the `sm` size up the full table returns (date, order no., customer, bag, items, payment, total). Searching always shows every match. Owner-page spacing on phones is also tighter.
