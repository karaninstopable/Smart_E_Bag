# Smart E-Bag - Database Architecture

> One MongoDB database (`smart_ebag`) shared by **every client**: the web app, the mobile app, the admin console and the ESP32 device (the device never touches the database directly, it only calls the backend API).
> **Rule: all apps use the same collections through the same backend API. Do not create a second database or copy these schemas into another service.**
> Source of truth: `backend/src/models/*.model.js` (Mongoose). Last updated: October 4, 2026.
> **Hosting: MongoDB Atlas (cloud), shared by the whole team. See section 8.**

---

## 1. Overview

- **Database:** MongoDB (Mongoose ODM), hosted on **MongoDB Atlas** (cluster `smart-ebag`, database `smart_ebag`). A local `mongodb://localhost:27017/...` URI still works for offline development (section 8).
- **9 collections:** `users`, `wallets`, `transactions`, `products`, `devices`, `pairingtokens`, `shoppingsessions`, `orders`, `invoices`.
- **All collections** have `_id` (ObjectId), `createdAt`, `updatedAt` (Mongoose `timestamps`) except `pairingtokens`, which only has `expiresAt`.
- **Money** is stored as a plain `Number` in rupees (INR) with 2 decimals (see section 6, this should become integer paise).
- **Secrets are never stored in plain text:** passwords (bcrypt), OTPs (SHA-256), device secrets (SHA-256), refresh tokens (SHA-256). Those fields are `select: false`.

## 2. Entity relationship diagram

```mermaid
erDiagram
    USER ||--|| WALLET : "has one"
    USER ||--o{ TRANSACTION : "makes"
    WALLET ||--o{ TRANSACTION : "records"
    USER ||--o{ SHOPPINGSESSION : "shops in"
    DEVICE ||--o{ SHOPPINGSESSION : "hosts (bagId = deviceId)"
    DEVICE ||--o{ PAIRINGTOKEN : "shows QR (deviceId)"
    PAIRINGTOKEN }o--o| USER : "claimed by"
    PAIRINGTOKEN }o--o| SHOPPINGSESSION : "starts"
    PRODUCT ||--o{ SHOPPINGSESSION : "in cart items.product"
    SHOPPINGSESSION ||--o| ORDER : "becomes (on checkout)"
    USER ||--o{ ORDER : "places"
    PRODUCT ||--o{ ORDER : "items.product"
    ORDER ||--|| INVOICE : "has one"
    USER ||--o{ INVOICE : "billed to"
```

Plain-text version:

```
User 1──1 Wallet 1──* Transaction *──1 User
User 1──* ShoppingSession *──1 Device   (ShoppingSession.bagId == Device.deviceId)
Device 1──* PairingToken ──(claimed by)── User, ──(starts)── ShoppingSession
ShoppingSession.items[] ──> Product           (cart, one entry per scanned RFID tag)
ShoppingSession ──(checkout)──> Order 1──1 Invoice
Order.items[] ──> Product (name/price copied = snapshot)
```

## 3. Collections

### 3.1 `users`
Everyone who can log in. Customers log in by **phone**, shop owners by **email**.

| Field | Type | Notes |
|---|---|---|
| name | String | 2-50 chars, required |
| email | String | **unique**, lowercase, validated. Customers created by phone get `phone_<number>@smartbag.com` |
| phone | String | **unique, sparse**; 10-digit Indian number (optionally `+91`) |
| password | String | bcrypt, `select:false`. Required only when `authProvider='local'` |
| role | enum | `customer` (default), `admin` (the shop owner), `employee` (legacy/unused) |
| authProvider | enum | `local` or `google` |
| googleId | String | unique, sparse |
| isEmailVerified / isPhoneVerified / isActive | Boolean | |
| otp / otpExpiry / otpAttempts / otpSentAt | String/Date/Number/Date | OTP is a **SHA-256 hash**; 10 min expiry; max 5 attempts; 30 s resend cooldown. All `select:false` |
| refreshToken | String | SHA-256 of the refresh token, `select:false` |
| lastLogin | Date | |
Indexes: `email` (unique), `phone` (unique sparse), `googleId` (unique sparse), `role`.

### 3.2 `wallets`
One wallet per user. The customer pays only from the wallet.

| Field | Type | Notes |
|---|---|---|
| user | ObjectId -> users | **unique** (1:1) |
| balance | Number | `>= 0`. **Default 10000 for testing - set to 0 for production** |
| currency | String | `INR` |
| isActive | Boolean | |

### 3.3 `transactions`
Ledger of every wallet movement (top-ups, purchases, refunds).

| Field | Type | Notes |
|---|---|---|
| user | ObjectId -> users | indexed |
| wallet | ObjectId -> wallets | |
| type | enum | `topup`, `purchase`, `refund` |
| amount | Number | |
| paymentMethod | enum | `card`, `upi`, `netbanking`, `wallet_internal`, `mock_gateway`, `razorpay` |
| status | enum | `pending`, `completed` (default), `failed` |
| description | String | |
| session | ObjectId -> shoppingsessions | set on direct Razorpay checkout payments |
| order | ObjectId -> orders | set once the order for that payment was created (idempotency) |
| gateway | String | `razorpay` for gateway payments (top-ups and direct bag payments) |
| gatewayOrderId | String | Razorpay order id (indexed, sparse) |
| gatewayPaymentId | String | Razorpay payment id, **unique sparse**: one payment can credit the wallet only once |
| referenceId | String | `TXN-<9 digits>` (random, not guaranteed unique) |

### 3.4 `products`
Store catalogue and stock. An item in the bag is identified by its **RFID tag**, which maps to a product.

| Field | Type | Notes |
|---|---|---|
| name, description | String | required (100 / 1000 chars max) |
| category | String | indexed |
| brand | String | default `Unknown` |
| price | Number | selling price, `>= 0`. Excludes tax |
| costPrice | Number | **optional**; used for profit. If missing, profit uses 70% of price ("estimated") |
| compareAtPrice | Number | MRP, optional |
| images | [{url, publicId}] | Cloudinary |
| stock | Number | `>= 0`; reduced by 1 per item at checkout |
| isPublished | Boolean | default true |
| rfidTags | [String] | indexed. Tags that map to this product |
Indexes: text index on `name`+`description`, `price`, `category`, `rfidTags`.

### 3.5 `devices`
One document per physical clip-on bag (ESP32 + RFID + OLED).

| Field | Type | Notes |
|---|---|---|
| deviceId | String | **unique**, uppercase, printed on the unit, e.g. `BAG-101` |
| secretHash | String | SHA-256 of the device secret, `select:false`. The secret is shown **once** at registration |
| status | enum | `idle` (free, showing a QR), `pairing` (QR on screen), `in-use` (a shopper's session is active), `offline` |
| lastSeenAt | Date | updated on every authenticated device call |

### 3.6 `pairingtokens`
The one-time value inside the QR on the OLED. Scanning it with a logged-in phone starts the session.

| Field | Type | Notes |
|---|---|---|
| token | String | **unique**, 32 random URL-safe chars (192 bits) |
| deviceId | String | indexed; which bag shows it |
| status | enum | `pending` -> `claimed` (used once) or `expired` |
| user | ObjectId -> users | set when claimed |
| session | ObjectId -> shoppingsessions | set when claimed |
| expiresAt | Date | now + **2 minutes**. **TTL index**: MongoDB deletes the document 10 min after expiry |

Rules: a new QR expires older pending QRs of the same bag; only the newest works; a token can be claimed once (atomic `findOneAndUpdate`).

### 3.9 `shoppingsessions`
One shopper using one bag from scan to checkout. This is the **session** the product is built around.

| Field | Type | Notes |
|---|---|---|
| user | ObjectId -> users | the shopper; indexed |
| bagId | String | the `deviceId` of the bag; indexed |
| status | enum | `active`, `completed` (paid), `abandoned` (logged off, idle, reset, empty exit) |
| items | [{product, rfidTag, addedAt}] | cart. One entry per scanned tag; scanning the same tag again removes it |
| totalAmount | Number | sum of product prices, recomputed on every save (pre-save hook). Excludes tax |
| paymentLockedUntil | Date | cart frozen until this time while a Razorpay payment is open (RFID scans get 409) |

Lifecycle: created on QR scan -> `active` -> ends through **one function** (`endSession` in `device.service.js`) which sets the status, sets `devices.status='idle'`, expires pending QRs and emits the `session_ended` socket event. Ends on: checkout, empty exit, shopper log-off, 30 min idle, bag reset.

### 3.7 `orders`
A completed purchase.

| Field | Type | Notes |
|---|---|---|
| orderNumber | String | **unique**, `ORD-<8 digits>` |
| user | ObjectId -> users | indexed |
| bagId | String | |
| items | [{product, name, price, rfidTag, quantity}] | **snapshot**: name and price copied at purchase time |
| subtotal, tax, totalAmount | Number | tax = 5% of subtotal; total = subtotal + tax |
| paymentStatus | enum | `pending`, `paid` (default), `failed` |
| paymentMethod | String | `Smart Wallet` |
| orderStatus | enum | `completed` (default), `cancelled` |
| invoiceNumber | String | copy of the invoice number |

### 3.8 `invoices`
Printable tax invoice, one per order.

| Field | Type | Notes |
|---|---|---|
| invoiceNumber | String | **unique**, `INV-<year>-<6 digits>` |
| order | ObjectId -> orders | **unique** (1:1) |
| user | ObjectId -> users | |
| customerName, customerEmail | String | snapshot |
| items | [{name, price, quantity, rfidTag}] | snapshot |
| subtotal, tax, totalAmount | Number | |
| paymentMethod, status | String | `Digital Wallet`, `PAID` |

## 4. Key flows and what they write

| Flow | Reads / writes |
|---|---|
| **Customer login** | `users` (find/create by phone, store hashed OTP, set `lastLogin`, `refreshToken`) |
| **Show QR on the bag** | `pairingtokens` (expire old pending, create new), `devices.status='pairing'` |
| **Phone scans QR** | `pairingtokens` (claim atomically), `shoppingsessions` (create `active`), `devices.status='in-use'`, `wallets` (read balance to push to the device) |
| **RFID scan** | `products` (find by `rfidTags`), `wallets` (balance check, 402 if short), `shoppingsessions.items` (add/remove) |
| **Checkout, option 1 (wallet)** | `wallets` (deduct), `transactions` (`purchase`), then the shared finalize step: `orders`, `invoices`, `products.stock` (-1 each), `endSession` (`shoppingsessions.status='completed'`, `devices.status='idle'`) |
| **Checkout, option 2 (Razorpay)** | `transactions` (`purchase`, `pending`, linked to the session), `shoppingsessions.paymentLockedUntil`; after a verified payment: transaction `completed`, then the same finalize step. Wallet is not touched |
| **Top-up (Razorpay)** | `transactions` (`topup`, `pending` on order creation -> `completed` after a verified signature or webhook), `wallets.balance` (`$inc`) |
| **Owner dashboard** | `orders` aggregation (revenue, COGS via `products.costPrice`, top sellers), `products` (stock), `shoppingsessions` (live bags) |

## 5. Realtime (Socket.io) - not stored, but part of the contract
Rooms: `session:<sessionId>` (cart + session events), `pair:<token>` (QR scanned). Events: `pair_success`, `cart_update`, `balance_low`, `checkout_success`, `session_ended`, `security_alert`.

## 6. Known weaknesses and recommended changes (give these attention before production)

| # | Issue | Why it matters | Recommended change |
|---|---|---|---|
| 1 | **Wallet deduction is not atomic** (`wallet.service.js` reads the balance, subtracts and saves) | Two simultaneous checkouts can spend the same money (double spend) | Use one atomic update: `findOneAndUpdate({user, balance:{$gte:amount}}, {$inc:{balance:-amount}})`, and use a MongoDB transaction across wallet + transaction + order + invoice + stock |
| 2 | **Checkout is not all-or-nothing**: wallet is debited first, then order/invoice/stock are written | If a later step fails the customer is charged with no order | Wrap in a MongoDB transaction (needs a replica set) |
| 3 | **Money stored as floating-point rupees** | Rounding errors accumulate | Store integer **paise** (or Decimal128) |
| 4 | **No unique "one active session" rule** | Race: two scans could create two `active` sessions for one bag or one user | Partial unique indexes: `{bagId:1}` and `{user:1}` where `status:'active'` |
| 5 | ~~`transactions` has no gateway fields~~ **Fixed Oct 4, 2026** | `gateway`, `gatewayOrderId`, `gatewayPaymentId` (unique sparse) added; top-ups go pending -> completed only after verification | Done |
| 6 | `transactions.referenceId`, `orderNumber`, `invoiceNumber` are random numbers | Collisions are possible | Use a counter/sequence or ULID |
| 7 | Order has no reference to its session; `rfidTag` can belong to several products | Hard to audit; a duplicated tag gives the wrong product | Add `order.session`; make `rfidTags` globally unique (separate `rfidtags` collection: `tag` unique -> product) |
| 8 | Wallet default balance is 10000 | Free money in production | Default 0 |
| 9 | Payroll and expenses exist only in the browser (not in the DB) | Lost on refresh; profit report is incomplete | New `expenses` and `employees`/`payroll` collections |
| 10 | No `stores` collection | Cannot support more than one store/gate | Add `stores` and reference it from `devices`, `products`, `orders` |
| 11 | Stock can drop below zero concurrently; no stock-movement history | Overselling; no audit trail | Atomic `$inc` with `stock >= 1` condition; add `stockmovements` |
| 12 | `employee` role still exists | Dead code | Remove (the 12345678 password was removed Dec 24) |

## 7. Using the same database from the web app and the mobile app

1. **Both apps talk to the same backend API** (`/api/...`); neither connects to MongoDB directly. This keeps the rules (wallet, session, tax) in one place.
2. Auth: cookie (web) or `Authorization: Bearer <accessToken>` (mobile). Same JWT.
3. Response shape is always `{ statusCode, success, message, data }`; errors `{ success:false, message }`.
4. Realtime: connect Socket.io to the same server, `emit('session:join', sessionId)` to receive `cart_update`, `session_ended`, etc.
5. Starting a session is **only** by scanning the bag QR (`POST /api/devices/pair {token}`). Typing a bag ID is a dev-only shortcut.
6. Full endpoint list: `HANDOFF.md` section 4. Device contract: `HARDWARE_GUIDE.md`.
7. If the mobile team needs a new field or collection, change the Mongoose model in `backend/src/models` and the API, not the client.

## 8. Where the database lives and how it is run

### 8.1 Hosting (changed on Oct 4, 2026)
| | |
|---|---|
| Provider | **MongoDB Atlas** (managed cloud MongoDB) |
| Cluster | `smart-ebag` (free M0 tier, a 3-node replica set) |
| Database | `smart_ebag` |
| Connection | `MONGO_URI` in `backend/.env` (`mongodb+srv://...`). **Only the backend connects.** The web app, mobile app and ESP32 use the backend API |
| Before | A MongoDB on the owner's laptop (`localhost:27017`). That data was copied to Atlas with `backend/src/scripts/copyDatabase.js` (9 collections, indexes kept, including the unique and TTL ones) |

Data copied on Oct 4, 2026: 13 users, 8 wallets, 27 transactions, 7 products, 5 devices, 38 shopping sessions, 14 orders, 14 invoices. These include test accounts and test orders.

### 8.2 Environments (recommended)
| Environment | Database name | Used for |
|---|---|---|
| Development | `smart_ebag_dev` | Daily work, test data. Everyone may write here |
| Demo / production | `smart_ebag` | Clean data only: real products, no test users, wallet default 0 |
Both can live in the same Atlas cluster; change only the database name at the end of `MONGO_URI`. Today the team shares `smart_ebag` and it contains test data.

### 8.3 Access and security
- **Database user:** one Atlas user with read/write on the cluster. Give each teammate their own user so access can be removed individually.
- **Network Access (Atlas):** every computer or server that runs the backend must be on the IP access list. For the team demo `0.0.0.0/0` (anywhere) is allowed. **Remove it afterwards**, and use fixed IPs or the hosting platform's IP.
- **Secrets:** the connection string contains the password. It lives only in `backend/.env` (not committed, not in the zip). **Rotate the password after the demo.**
- Passwords, OTPs, refresh tokens and device secrets are stored hashed (section 1).

### 8.4 Capacity, backup and cost (free tier)
- 512 MB storage and shared CPU: enough for a demo and a few thousand orders, **not for production**. Upgrade to a paid cluster before real customers.
- The free tier has **no automatic backups**. Use Atlas Backup (paid), or run `copyDatabase.js` to another database on a schedule.
- Atlas is a replica set, so **MongoDB transactions are available**. This is what the checkout fixes in section 6 (atomic wallet, all-or-nothing checkout) need. A plain local MongoDB does not support them unless set up as a replica set.

### 8.5 Rules when several people share one database
1. Do not run the seed script (`npm run seed`) against the shared database: it **deletes all products**. Use your own local database for experiments.
2. Do not drop collections or change schemas without telling the team. Schema changes go through the Mongoose models in `backend/src/models` and are reviewed.
3. Test accounts are visible to everyone; do not store real customer data until the cleanup in 8.2 is done.
4. Use `copyDatabase.js <source> <target>` to clone data (it replaces the target collections).
