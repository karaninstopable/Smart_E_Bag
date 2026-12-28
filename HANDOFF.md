# 🛒 Smart E-Bag — Living Handoff & Architecture Document

> **Start with `PROBLEM_STATEMENT.md`** (idea, status, work plan). Also: `DATABASE_ARCHITECTURE.md` (schemas).  
> **Document Status**: Active / Living Document  
> **Last Updated**: October 4, 2026  
> **System Architecture**: Node.js + Express + MongoDB + Socket.io + React + Vite + Tailwind CSS + IoT RFID Integration  

---

## 📌 1. Executive Summary & Project Overview

**Smart E-Bag** is a full-stack, IoT-enabled autonomous cashierless supermarket platform. Designed for high-efficiency retail environments, it eliminates traditional checkout lines by linking physical shopping bags/carts with 13.56 MHz RFID microchips, digital wallets, and automated store exit geofencing.

The system connects three core client roles into a unified real-time ecosystem:
1. 🛍️ **Customer / Shopper**: Self-service shopping with live Smart Bag tracking, automatic digital wallet billing, and digital invoices.
2. 🏪 **Store Owner / Admin**: Real-time store revenue analytics, live active bag session monitoring, and real-time Socket.io anti-theft exit gate security alarms.
3. 📦 **Inventory Manager / Employee**: Stock control, product creation, and attaching physical RFID tags using the **Manual RFID Hardware Scanner**.

---

## 👥 2. Primary Clients & Role-Based Usability Workflows

### 🛍️ Client Role A: Customer (Shopper)
* **Goal**: Frictionless, line-free shopping with real-time cart tracking and automatic wallet billing.
* **Key Use Cases**:
  - **📲 Mobile Phone + Direct OTP Login**: Login using 10-digit Indian phone number with direct SMS OTP verification.
  - **Connect Smart Bag**: Scan the dynamic QR on the bag's OLED; the account is mirrored onto the bag with no typing.
  - **Live Cart Display**: Real-time item additions/removals with speech audio feedback ("Wireless Headphones added").
  - **💳 Direct Bank Payment Gateway**: Top-up wallet using free simulated UPI / NetBanking / Debit Card direct account deduction with 3D Secure Bank OTP.
  - **Autonomous Checkout**: 1-click payment with 5% tax computation and instant printable tax invoice generation.
  - **Store Exit Geofencing**: Walk out of store gates with automatic wallet deduction.

### 🏪 Client Role B: Store Owner (Admin)
* **Goal**: High-level store operational monitoring, revenue tracking, and security gate oversight.
* **Key Use Cases**:
  - **📧 Email + Direct OTP Login**: Secure executive login via work email and OTP.
  - **Executive Analytics Dashboard**: Monitor Total Revenue, Active Cart Sessions, Product Count, and Registered Customers.
  - **Live Active Bag Monitoring**: Real-time table tracking all in-store active shopper bags via Socket.io.
  - **🚨 Anti-Theft Security Alarm Console**: Visual and audio alarm alert when a customer attempts store exit without sufficient wallet funds.

### 📦 Client Role C: Inventory Manager (Employee)
* **Goal**: Product catalog management, stock replenishment, physical RFID tag pairing, and monthly profitability control.
* **Key Use Cases**:
  - **📧 Email + Direct OTP Login**: Dedicated login portal for inventory staff.
  - **Manual RFID Hardware Scanner**: Scan 13.56 MHz RFID tags using hardware readers or simulated scan signals.
  - **Inventory Creation & Editing**: Create new products, assign prices (₹ INR), compare MRPs, upload images, and set stock quantities.
  - **📊 Monthly Financial & Payroll Manager**: Track gross monthly sales, COGS, employee salaries register, store operational expenses, net profit, and net margin %. Export CSV statements.


---

## 🏗️ 3. Architecture & Technical Implementation

```
[ ESP32 / MFRC522 RFID Hardware ] ──(Wi-Fi / HTTP POST)──┐
                                                           ▼
[ Client Browser / React App ] ◄──(Socket.io WebSockets)─── [ Express.js Backend API ]
   • Customer Portal                                         • Auth & JWT Service
   • Admin Store Console                                     • RFID & Session Controller
   • Inventory Manager Portal                                • Wallet & Checkout Service
                                                           │
                                                           ▼
                                                   [ MongoDB Database ]
```

### Key Modules Implemented:
1. **Authentication & Role Authorization (`auth.service.js`)**:
   - Supports roles: `customer`, `admin`, `employee`.
   - Dynamic OTP by default; **temporary demo mode** `DEMO_OTP=123456` in `.env` accepts a fixed code (never in production). The old email/password login (and its `12345678` fallback) has been removed.
   - Dynamic user auto-provisioning for testing.
   - Protected routes in frontend (`ProtectedRoute.jsx`) and backend (`authorize('admin', 'employee')`).

2. **Product Catalog & Manual RFID Scanner (`product.service.js`, `ManualRfidScanner.jsx`, `AddProductModal.jsx`)**:
   - Product schema with `rfidTags` indexing.
   - Integrated manual RFID scanner for inventory managers with hardware beep sound effects and chip simulation.

3. **Smart Bag Real-Time Session Engine (`rfid.service.js`, `socketClient.js`)**:
   - Socket.io room joining (`session:join`) for instant cart updates when RFID tags are scanned.
   - Speech Synthesis voice feedback on item scan.

4. **Digital Wallet & Autonomous Checkout (`wallet.service.js`, `checkout.service.js`)**:
   - Starting bonus balance (₹10,000.00).
   - Wallet balance updates (**not yet atomic - see DATABASE_ARCHITECTURE.md section 6, must fix before production**), order number generation, tax calculation, and tax invoice modal.

5. **Store Exit Geofence & Anti-Theft Security Gate (`geofence.service.js`)**:
   - Gate exit simulation.
   - Triggers `security_alert` Socket.io broadcast to Admin Store Console if balance shortfall occurs.

---

6. **Session-based QR Login & Device Auth (`device.service.js`, `deviceAuth.middleware.js`, `PairPage.jsx`, `DeviceSimulatorPage.jsx`)**:
   - Each bag registers as a `Device` with a hashed secret; hardware authenticates with `x-device-id` / `x-device-secret`.
   - Bag requests a one-time 2-minute QR (`/api/devices/pairing`); a logged-in phone scanning it hits `/pair?t=...` -> `POST /api/devices/pair` starts the shopping session and notifies the bag live (`pair_success`).
   - `/api/rfid/scan` now requires device auth; responses include `totals` (subtotal, tax, grandTotal, balance); items the wallet can't cover get HTTP 402 + `balance_low`.
   - In-app camera scanner at `/scan` (`ScanBagPage.jsx`, `html5-qrcode`); dev server runs HTTPS (self-signed) because phone cameras require a secure context.
   - Idle sessions (30 min) are auto-abandoned. `/device-sim` simulates the OLED for hardware-free testing.

7. **Dynamic OTP login (hardened)**: `crypto.randomInt` OTPs, hashed, 10 min expiry, 5 attempts, 30 s resend cooldown, no universal OTP, never returned in responses. Delivery by SMS gateway and/or Gmail SMTP.

## 🚀 4. Quick Execution & API Reference

### Terminal Commands to Run:
```bash
# Backend (Port 5000)
cd backend && npm run dev

# Frontend (Port 5173)
cd frontend && npm run dev
```

### API Endpoint Summary:
| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| `GET` | `/api/products` | Public | Fetch products with category search & pagination |
| `POST` | `/api/products` | Admin / Employee | Create product with attached RFID tags |
| `POST` | `/api/rfid/start-session` | Protected | Link customer user account to Smart Bag ID |
| `POST` | `/api/rfid/scan` | Device (`x-device-id`/`x-device-secret`) | Scan RFID tag into the bag; returns totals + balance |
| `POST` | `/api/rfid/simulate-scan` | Protected | Customer simulates a scan on own active bag |
| `POST` | `/api/devices/pairing` | Device | Get fresh login QR (`force:true` = reset bag) |
| `GET` | `/api/devices/pairing/:token` | Device | Poll QR scan status |
| `GET` | `/api/checkout/orders/:id/invoice` | Protected | Download the invoice as a PDF |
| `POST` | `/api/checkout/razorpay/order` | Protected | Option 2: Razorpay order for the bag total (freezes the cart) |
| `POST` | `/api/checkout/razorpay/verify` | Protected | Verify payment, create order + invoice, end session |
| `POST` | `/api/checkout/razorpay/cancel` | Protected | Popup closed: unfreeze the cart |
| `POST` | `/api/wallet/razorpay/order` | Protected | Create a Razorpay order + pending top-up entry |
| `POST` | `/api/wallet/razorpay/verify` | Protected | Verify payment signature, credit wallet (idempotent) |
| `POST` | `/api/wallet/razorpay/webhook` | Razorpay signature | Backup credit if the browser closed early |
| `POST` | `/api/devices/pair` | Protected | Phone claims scanned QR, starts session |
| `POST` | `/api/devices/logoff` | Protected | Shopper leaves an empty bag; bag freed, device shows new QR |
| `GET` | `/api/devices/state` | Device | idle / in-use (+ shopper name, total, balance) for firmware |
| `GET` | `/api/rfid/active-session` | Protected | Live session + wallet totals (restores `/bag` after a scan) |
| `GET` | `/api/admin/orders` | Admin / Employee | Every order in the store (owner view) |
| `GET` | `/api/admin/orders/:id/invoice` | Admin / Employee | Owner downloads any invoice PDF |
| `GET` | `/api/admin/sales-summary` | Admin / Employee | Real sales, COGS, gross profit, top products (last N days) |
| `POST` | `/api/devices` | Admin | Register a bag, returns secret once |
| `POST` | `/api/checkout/process` | Protected | Perform autonomous wallet payment |
| `POST` | `/api/geofence/exit-gate` | Protected | Simulates store exit gate check |
| `GET` | `/api/admin/analytics` | Admin / Employee | Fetch store metrics & total revenue |
| `GET` | `/api/admin/sessions` | Admin / Employee | Fetch all active live shopping bag sessions |

---

## 💡 5. Next Steps & Recommended Enhancement Roadmap

To further elevate the Smart E-Bag application for commercial deployment, the following features are recommended:

1. **📊 Visual Sales & Revenue Analytics Charts**: Integrate Recharts/Chart.js on the Admin Console for daily revenue trends, top-selling RFID items, and peak shopping hours.
2. **🏷️ Dual Barcode / QR Code Scanner**: Support camera-based QR/Barcode scanning alongside RFID for legacy products.
3. **🔔 Real-time SMS & Email Receipt Notifications**: Send Twilio SMS or Nodemailer PDF invoices directly to customer phones upon checkout.
4. **🏬 Multi-Gate Security System**: Expand geofencing to support multiple numbered store exits (Gate #1 North, Gate #2 South) on the admin console.
5. **🖨️ PDF Invoice Download & Print**: Add 1-click PDF download for tax invoices using `jsPDF` or `html2pdf`.

---

## 6. Open Items / Status (updated Oct 4, 2026)

- **Oct 6 (phone UI redesign)**: every customer page fits one 390x844 screen, single teal accent, no emojis, new shell + shared `utils/format.js` and `.card/.btn-*` styles; product lists no longer capped at 10. Restart the Vite dev server after pulling (Tailwind config).
- **Oct 4 (auto QR address)**: `PUBLIC_APP_URL=auto` detects the laptop's current LAN IP per QR (works on home/college Wi-Fi and hotspots); `/device-sim` shows the phone address.
- **Oct 4 (demo products)**: 10 cheap products added (`data/extraProducts.js`, `scripts/addExtraProducts.js`); scan buttons list all products; red insufficient-balance messages on phone and bag screen. NOTE: `npm run seed` deletes ALL products - never run it on the shared Atlas database.
- **Oct 4 (orders visibility)**: customers see only their own orders; owner has an All Orders tab (`GET /api/admin/orders`, owner invoice download); login no longer pre-fills a shared phone.
- **Oct 4 (PDF invoice)**: `GET /api/checkout/orders/:id/invoice` returns the invoice as a PDF (pdfkit); download buttons on Orders and on the post-payment receipt.
- **Oct 4 (two payment options)**: checkout offers 1) autonomous wallet payment or 2) Razorpay (UPI/card/net banking, wallet untouched), cart frozen during a Razorpay payment, shared `finalizeOrder`. Exit-gate still wallet-only.
- **Oct 4 (Razorpay)**: wallet top-ups now go through Razorpay (test keys) with server-side signature verification, idempotent credit and a webhook backup; free `/wallet/topup` closed. Open: add the webhook in the Razorpay dashboard once the backend has a public URL; refunds; live keys + KYC.
- **Oct 4 (Atlas)**: database moved to MongoDB Atlas for shared live data (see README). Open: allow teammates' IPs in Atlas Network Access, rotate the DB password after the demo, remove `0.0.0.0/0` afterwards.
- **Oct 4 (demo screen)**: `/device-sim` is zero-setup in dev (`POST /api/devices/dev-bootstrap`, `BAG-DEMO`) - laptop shows the QR like the OLED will, phone scans it. Remove the endpoint with `DEV_LOGIN`.
- **Oct 4 (session logout)**: `endSession()` frees the bag after checkout / empty exit / log off / idle / reset, emits `session_ended`, device shows a new QR for the next shopper. Checkout + exit gate now verify session ownership; manual bag-ID start is dev-only. Done: "close the session on the device". Still open: real firmware, gateway, exit-gate hardware.
- **Oct 4 (two logins)**: only Customer (phone) and Shop Owner (email, role `admin`) logins; owner lands on `/inventory` with Stock, Sales/Profit/Loss (real, `GET /api/admin/sales-summary`) and Live Store tabs. Open: save payroll/expenses to the DB, add costPrice to the Add Product form, retire the `/admin` route and `employee` role if unused.
- **Oct 4 (demo OTP)**: `DEMO_OTP=123456` set in `backend/.env` so first login works without SMS/email. applies to phone, admin/inventory email login and email verification. REMOVE it (and configure `TWOFACTOR_API_KEY` / SMTP) for the real-time OTP demo. Razorpay still deferred.
- **Oct 4**: scan-first phone UX - customer login lands on `/scan`, Home hero button, mobile bottom tab bar, `/bag` now restores the active session and shows wallet balance (previously blank after a scan).

- **Done**: QR session login, device secret auth on scan, balance/total on scan, low-balance block, idle-session expiry, hardware contract documented in `HARDWARE_GUIDE.md`.
- **Needs your setup**: delivery credentials in `backend/.env` (`SMTP_USER`/`SMTP_PASS` for a Gmail app password, and/or `TWOFACTOR_API_KEY`) - without one, no OTP can be delivered and phone login cannot complete. Windows firewall may need an inbound rule for TCP 5173 for phone testing.
- **TEMPORARY dev login**: `POST /api/auth/dev-login` + a dashed button on the customer login tab (dev server only), gated by `DEV_LOGIN=true`. Lets a phone log in with just a phone number until OTP delivery is configured. Remove it (see README) before any real deployment.
- **Phone testing**: open `https://<laptop-ip>:5173` (accept the self-signed certificate warning once), log in, then use **Scan Bag**.
- **Oct 24**: ESP32 OLED QR firmware (PN532 HW-147 on I2C, button GPIO32) added (`firmware/smart_ebag_bag`, wiring in HARDWARE_GUIDE section 6), untested on hardware.
- **Dec 24 (firmware v2)**: sketch rewritten for the built board: buzzer + LED feedback, second button (TAG READER mode to read real tag UIDs), a tag must leave the reader before it can toggle again, Wi-Fi/PN532 retry instead of freezing, shows the added/removed product name. Not compiled or flashed yet; buzzer/LED/button2 pins (GPIO25/26/33) are assumed - verify against the perfboard. Details in `HARDWARE_GUIDE.md` section 6.
- **Dec 24 (cleanup)**: removed the unused email/password sign-up, Google login, email-verify/resend routes (backend, `AuthContext`, `authService.js`, Register/VerifyEmail pages), `optionalAuth`, `validate.middleware.js`, an unused distance helper, `frontend/dist`, and four redundant docs. Customer (phone OTP) and owner (email OTP) logins are untouched. The old files are backed up in `Downloads/smart-ebag-removed/`.
- **Dec 24 (database)**: the Atlas cluster no longer exists (DNS `ENOTFOUND`), so `backend/.env` now uses local MongoDB `mongodb://localhost:27017/smart_ebag_dev` (re-seeded 16 products; bag `BAG-ESP01` re-registered, new secret put in the sketch). To share data again, create a new Atlas cluster and set `MONGO_URI`.
- **Not done yet**: exit-gate hardware (OLED firmware now exists), Razorpay top-ups, admin device-status view, charge-on-"Finish" vs exit-gate decision (both exist today).
