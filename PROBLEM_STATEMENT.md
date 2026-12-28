# Smart E-Bag - Problem Statement & Work Plan

> Start here. This file explains **what we are building and why**, **what is already done**, and **what the next developer must do**.
> Deeper references: `HANDOFF.md` (architecture + API table), `HARDWARE_GUIDE.md` (device API contract), `README.md` (module-by-module log).
> Last updated: October 4, 2026

---

## 1. The idea in one line

**FASTag, but for shopping.** A FASTag lets a car pass a toll gate without stopping to pay; the Smart E-Bag lets a shopper walk out of a supermarket without a cashier.

## 2. The problem

Supermarket checkout is slow and labour-heavy:
- Shoppers queue at the cashier even for a few items.
- The store needs cashiers, billing counters and scanning staff.
- Existing "scan and go" solutions need the shopper to scan every barcode with a phone, or need an expensive camera-and-sensor store build-out.
- Paying depends on the shop owner's counter and card machine.

**Goal:** a cashierless, seamless shopping experience that works with ordinary products and ordinary supermarkets, where the shopper never depends on the shop owner to pay.

## 3. The solution

A small **clip-on device** (the "Smart E-Bag unit") that clips onto *any* bag or trolley the customer already has.

Each unit contains:
| Part | Job |
|---|---|
| **ESP32** microcontroller (Wi-Fi) | Brain of the device; talks to the backend |
| **RFID reader** (13.56 MHz, e.g. MFRC522) | Reads the RFID tag on each product dropped into / removed from the bag |
| **OLED display** | Shows the login QR, then the running total and wallet balance |
| Battery | Power |

Every product in the store carries an RFID tag that identifies it.

### The shopper's journey

1. **Clip on.** The shopper clips the device onto their bag. The OLED shows a **dynamic QR code** (new every 2 minutes, valid for one scan only).
2. **Scan to start.** The shopper opens the Smart E-Bag **mobile app** (web app), taps **Scan**, and scans the QR. No typing, no OTP at this point - they are already logged in on their phone. (First-time login uses a mobile-number OTP once.)
3. **Session starts, account is mirrored.** The session is bound to that shopper's login only. The device OLED now shows their **name and wallet balance**.
4. **Shop.** Dropping an item in the bag makes the RFID reader identify it; it is added to the cart. Taking it out removes it. After every change the OLED shows the **running total (incl. tax) and remaining wallet balance**, and the phone shows the live cart.
5. **Low balance protection.** If the wallet cannot cover an item, it is refused and the OLED/phone says how much to add.
6. **End shopping.** The shopper chooses **one of two payment options**: **(1) autonomous payment**, the total is deducted automatically from the wallet, or **(2) Razorpay**, pay the bag total directly by UPI / card / net banking without using the wallet. Either way an invoice is generated and the session is **logged out** from the device (or the wallet is charged at the exit gate).
7. **Return the device.** The shopper leaves the clip-on device at the supermarket (the OLED returns to showing a fresh QR for the next shopper) and walks out - no cashier, no queue.

### Wallet and payments (important)

The customer pays from an **in-app wallet**. The wallet is topped up through a **payment gateway (UPI / card / net banking)**, directly by the customer, so the customer **never has to rely on the shop owner or a counter** to pay. The shop owner just sees the sales in their dashboard.

### Shop owner's side

The owner has **one login** and one dashboard to see:
- **Stock** per product (reduces automatically on each sale; low-stock warning).
- **Sales, profit and loss** (revenue, cost of goods, payroll, expenses, net profit or loss, best sellers).
- **All orders**: every purchase (customer, bag, items, payment method) with a PDF invoice per order. Customers see only their own orders.
- **Live store**: which bags are active right now, and security alarms if someone leaves the store with unpaid items.

There are exactly **two logins**: **Customer** and **Shop Owner**.

---

## 4. What is built (as of Oct 4, 2026)

Stack: Node.js + Express + MongoDB + Socket.io (backend), React + Vite + Tailwind (frontend).

| Area | Status |
|---|---|
| Customer login by mobile OTP; shop owner login by email OTP | Done (using a **temporary fixed demo OTP `123456`**, see section 6) |
| Device registration with a secret key per bag (`x-device-id` / `x-device-secret`) | Done |
| **Dynamic one-time QR** (2-minute expiry, single use, only the newest QR on a bag works) | Done |
| Phone QR scanner (in-app camera at `/scan`, also works from the phone's own camera) -> starts session, **no OTP** | Done |
| Session mirrors account to device (name + wallet balance pushed live over Socket.io) | Done |
| RFID scan -> add/remove item, running total with 5% tax, wallet balance, **low-balance block** (HTTP 402) | Done |
| Live cart on phone with voice feedback; wallet balance shown | Done |
| **PDF invoice download**; Wallet, **Razorpay top-up (test mode)**, **two checkout options (wallet or Razorpay)**, ledger; checkout deducts wallet atomically, creates order + invoice, reduces stock | Done |
| Exit-gate check with security alarm to the owner on insufficient funds | Done (simulated button) |
| Idle sessions (30 min) auto-abandoned | Done |
| **Session logout**: after payment the shopper is logged off the device, the bag is freed and a new QR is shown for the next shopper (`session_ended` event, `GET /api/devices/state`) | Done (simulator); firmware pending |
| Checkout/exit only act on the caller's own session; QR is the only way to start a session (manual bag-ID start is dev-only) | Done |
| Shop owner dashboard: stock, **real** sales/profit/loss from orders, live store | Done |
| `/device-sim` page that acts like the OLED so everything can be tested **without hardware** | Done |

Run it: see `README.md`. Quick version: MongoDB running; `cd backend && npm run dev` (port 5000); `cd frontend && npm run dev` (**port 5173 only**, HTTPS with a self-signed certificate so phone cameras work). Create a test bag: `node backend/src/scripts/createDevice.js BAG-101`, then open `/device-sim`.

---

## 5. What needs to be done (the work plan)

Listed in the order we recommend. "Must" items are required for the real demo.

### A. Payment gateway - DONE in TEST mode (Oct 4, 2026); live mode remaining
Razorpay checkout, server-side signature verification, idempotent wallet credit and a webhook backup are built and tested (see `README.md`, "Razorpay payment gateway"). **Remaining:** register the webhook in the Razorpay dashboard (needs a public URL), refunds, and for real money: Razorpay KYC + live keys. Original requirements for reference:
Replace the simulated wallet top-up with a real gateway (Razorpay recommended - UPI, cards, net banking, test mode available).
- Backend: create-order endpoint (amount -> gateway order), **webhook** + signature verification that credits the wallet only after the gateway confirms payment, idempotency so a retried webhook never credits twice, a transaction record for each top-up.
- Frontend: replace `PaymentGatewayModal.jsx` (currently a mock) with the gateway checkout; show success/failure; refresh wallet.
- Never trust the browser's "payment succeeded" - only the verified webhook credits the wallet.
- Add refunds / failed-payment handling and low-balance "top up now" shortcut from the bag screen.
- Files to start from: `backend/src/services/wallet.service.js`, `backend/src/controllers/wallet.controller.js`, `frontend/src/pages/WalletPage.jsx`.

### B. Real OTP delivery (Must for the live demo)
Today `DEMO_OTP=123456` in `backend/.env` makes every login accept a fixed code and sends nothing.
- For the real demo: **delete `DEMO_OTP`** and configure delivery - SMS (`TWOFACTOR_API_KEY`, or Fast2SMS/Twilio keys) and/or Gmail SMTP (`SMTP_USER`, `SMTP_PASS`). The real OTP logic (hashed, 10-minute expiry, 5 attempts, 30 s resend cooldown) is already in place; it just needs a delivery channel.
- Then also remove the temporary dev quick-login (`DEV_LOGIN`, `devLoginByPhone`, the dashed button in `LoginPage.jsx`).

### C. ESP32 firmware (Must)
Write the device firmware. The full API contract (endpoints, headers, payloads, error codes, timings) is in `HARDWARE_GUIDE.md`. In short the firmware must:
1. Connect to Wi-Fi; hold the device ID and secret.
2. Call `POST /api/devices/pairing` -> draw the returned `qrUrl` as a QR on the OLED; refresh before the 2-minute expiry.
3. Learn when the phone scanned it (poll `GET /api/devices/pairing/:token`, or Socket.io `pair_success`).
4. Show the shopper's name and wallet balance, then on every RFID read call `POST /api/rfid/scan` and show total + balance (or the low-balance message on HTTP 402).
5. When the session ends, return to step 2 (fresh QR).
6. Handle Wi-Fi loss (queue or retry) and debounce tag reads (the same tag read twice quickly must not toggle the item twice).

### D. Close the session cleanly on the device - DONE on the backend (Oct 4, 2026)
Checkout, empty exit, shopper log-off, idle timeout and bag reset all call `endSession()`: bag set to `idle`, pending QR expired, `session_ended` event sent. The simulator already reacts (thank-you, then a new QR). **Remaining:** the real ESP32 firmware must implement the same behaviour (see `HARDWARE_GUIDE.md` section 5.1).

### E. Decide the checkout moment (Must - product decision)
Both exist today: a **Finish / checkout** button and an **exit-gate** simulation. Decide the real rule (charge on *Finish*, or when the exit gate detects the bag). If exit-gate based, a real gate reader (RFID/BLE/geofence) must be designed and the "unpaid exit" alarm wired to it. Also define what happens when a shopper finishes with an empty bag, or walks out without finishing.

### F. Shop owner improvements (Should)
- Save payroll and expenses to the database (currently typed in the page and lost on refresh).
- Add a **cost price** field to the Add Product form (the field exists; products without it are costed at an estimated 70% of price and flagged "estimated").
- Stock alerts, per-day sales charts, CSV export from real data, tag-pairing workflow for new products.
- Retire the leftover `/admin` route and `employee` role if the single owner login is final.

### G. Security and hardening (Should, before any real deployment)
- Remove every demo/dev shortcut listed in B. Set `NODE_ENV=production`.
- Rotate `JWT_SECRET`; use HTTPS with a real certificate (the dev self-signed one is for local testing only).
- Rate limiting is on for auth routes; review it for device routes too.
- Device secrets are stored hashed; plan how to rotate or revoke a lost/stolen device.
- Guard against shoplifting beyond the wallet check (removing a tag, tag swapping) - decide acceptable risk.

### H. Product / UX (Nice to have)
Native mobile app or PWA install, multiple stores/gates, SMS/e-mail receipts, PDF invoices, refunds/returns, offers and loyalty.

---

## 6. Temporary shortcuts currently in the code (remove before production)

| Shortcut | Where | Remove by |
|---|---|---|
| Fixed OTP `123456` for all logins | `DEMO_OTP` in `backend/.env`; `getDemoOtp()` in `auth.service.js` | Delete the env line |
| Phone quick-login without OTP | `DEV_LOGIN=true`; `devLoginByPhone`; dashed button in `LoginPage.jsx` | See `README.md` "Temporary dev login" |
| ~~Simulated payment gateway~~ | replaced by Razorpay (test keys `rzp_test_...` in `backend/.env`) | Swap to live keys after KYC |
| Simulated exit gate button, simulated scan buttons | `SmartBagPage.jsx`, `/api/rfid/simulate-scan` | Replace with real hardware |
| `PUBLIC_APP_URL` set to a laptop IP | `backend/.env` | Set to the real site URL (it is what the QR encodes) |

## 7. Key design decisions (so you do not re-argue them)

- **Session-based login via QR**, not typing credentials on the device. The QR token is random, single-use, short-lived and bound to one device.
- **Device authenticates with its own secret**; the bag identity always comes from the authenticated device, never from the request body.
- **The phone app is this React web app** (HTTPS needed for camera). No separate native app for now.
- **Wallet is the only payment method at checkout**; the gateway only tops up the wallet.
- **Dynamic OTP in the real system.** The fixed OTP exists only to unblock demos.
- **Two logins only:** Customer (mobile OTP) and Shop Owner (email OTP).

## 8. Definition of done for the demo

A person clips the device on a bag, scans the OLED QR with their phone (already logged in), sees their wallet balance on the OLED, drops three tagged products in, watches the total and balance update on both screens, taps Finish, sees the wallet deducted and an invoice, and the OLED returns to a fresh QR - with the wallet topped up beforehand through the **real payment gateway** and the first login done with a **real OTP sent to their phone**. The shop owner sees the sale, reduced stock and updated profit instantly.
