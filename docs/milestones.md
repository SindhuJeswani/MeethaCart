# MeethaCart — FYP Milestones Checklist & Defense Tracker

This checklist tracks the implementation, security validations, and test evidence for the Final Year Project defense.

---

## Milestone 1 (M1): Role-Based Auth & Profile Management
- [x] User Model with strict validation (`buyer`, `seller`, `admin`, language pref)
- [x] Otp Model with bcrypt hashing & 5-minute MongoDB TTL
- [x] OTP Rules Implementation:
  - [x] 6-digit generation
  - [x] Hash comparison (never plain text in DB)
  - [x] Single-use enforcement (`consumed` flag)
  - [x] Maximum 5 wrong attempts lock
  - [x] 60-second resend cooldown timer
  - [x] Hourly rate limit (max 5 requests/hour per email)
- [x] Email Service with `EMAIL_MODE=dev` console output & SMTP config
- [x] Signup flow for Buyer & Seller: account details, OTP verification, then delivery address (buyer) or store information (seller)
- [x] Sign in for all roles with email and password (SRS 4.3); the code by email is for sign-up and password reset only
- [x] Forgot & Reset password flow with OTP
- [x] Express JWT Authentication Middleware
- [x] Express Role-Based Authorization Middleware (`buyer`, `seller`, `admin`)
- [x] User Profile APIs (Get my profile, Update profile & language)
- [x] Public Baker Profile (`/seller/:id`) with shareable link
- [x] Seller approval gating (pending, rejected and blocked sellers cannot sign in)
- [x] Client Auth Screens (Login, Register, OTP Verify, Complete Profile, Forgot Password, Reset Password)
- [x] Preferred language (English or Urdu) chosen at sign-up and editable in the profile. The screens are in English; the setting is used by chat translation in FYP-II

---

## Milestone 2 (M2): Admin Panel
- [x] Admin Dashboard KPI metrics API (Users, Sellers, Pending, Items)
- [x] Seller Approval / Rejection / Blocking API & UI table
- [x] User Management API & view
- [x] Category Management (CRUD with name, slug, description, image)
- [x] Integrity check: prevent deleting categories with attached items
- [x] Platform orders view with filters
- [x] Client Admin Layout with responsive sidebar & role protection

---

## Milestone 3 (M3): Bakery Item Management, Browsing & Catalog
- [x] Item Model with seller ref, category ref, price, stock, prep time, eggless flag
- [x] Multer upload middleware with file type validation (.jpg, .jpeg, .png, .webp) & 5MB size limit
- [x] Seller item management (Add, Edit, Delete, Stock toggle) restricted to approved sellers
- [x] Ownership validation (Sellers can only modify their own items)
- [x] Public item catalog API with multi-criteria search & filtering
  - [x] Keyword search (title & description)
  - [x] Category filter
  - [x] Price range slider ($min \to max$)
  - [x] Seller filter
  - [x] Pagination & sorting
- [x] Public Item Details Page with image gallery and seller card
- [x] Public Baker Storefront Page listing their items
- [x] Warm bakery UI theme (cream, caramel, chocolate) with responsive cards & filters

---

## Milestone 4 (M4): Shopping Cart & Order Placement
- [x] Cart Model & API (`/api/cart`: get, add, update quantity, remove, clear)
- [x] Cart UI (`CartPage.jsx`) with live item availability & stock checks
- [x] Multi-seller checkout splitting into separate per-seller orders (`POST /api/orders`)
- [x] Order Confirmation Page (`OrderConfirmationPage.jsx`)

---

## Milestone 5 (M5): Order Tracking & History
- [x] Strict sequential order lifecycle (`Placed -> Accepted -> Preparing -> Ready -> Completed` or `Rejected`)
- [x] Seller Order Management (`SellerOrders.jsx`) with accept, reject (with reason & stock restore), and status progression
- [x] Buyer Order History (`BuyerDashboard.jsx`) & Live Order Tracking (`OrderTrackingPage.jsx`)
- [x] M1–M6 automated verification suite (`server/scripts/verifyM1toM6.js`)

---

## Milestone 6 (M6): Cash on Delivery and Wallet Payment
- [x] Wallet Model & Service (`Wallet.js`, `walletService.js`) auto-created for buyer & seller accounts
- [x] Wallet API (`/api/wallet`, `/api/wallet/topup`) with positive/cap validation & transaction history
- [x] Checkout payment selector (`COD` vs `Wallet`) with insufficient balance guard
- [x] Seller payout on completed `Wallet` orders
- [x] Refunds come back as points (1 point = Rs. 1), shown next to the money in the wallet and usable for all or part of a later order
- [x] Notice that no real money is used, protected `/wallet` route, and Navbar link (`verifyWalletM6.js`: 14/14 passing)

---

## Milestone 7 (M7): Follow & Notifications
- [x] Follow and unfollow a seller, follower count, followed sellers list
- [x] Followers hear about new and updated items
- [x] Notifications saved in the database and shown live with Socket.IO (checked every 15 seconds while the live connection is down)

---

## Milestone 8 (M8): Custom Requests & Bidding
- [x] Buyers post, edit and close requests with reference pictures; budget is optional
- [x] Approved sellers accept the buyer's budget, bid their own price or withdraw; one active bid per request
- [x] The buyer sees all interested bakers and picks one as final
- [x] Live chat between the buyer and one baker about a request
- [x] Accepting a bid creates the order, closes the request and tells the other bidders
- [x] Requests close by themselves at the bidding deadline

---

## FYP-I against the final SRS (`MeethaCart_SRS_FINAL.pdf`)

| SRS | Feature | Status |
|---|---|---|
| 4.1–4.2 | Buyer and seller sign up | Done |
| 4.3 | Sign in | Done |
| 4.4–4.5 | Admin approval and rejection of sellers | Done |
| 4.6–4.7 | Admin blocking and unblocking | Done |
| 4.8 | Update profile and preferred language | Done |
| 4.9–4.11 | Create, update and delete item listings | Done |
| 4.12 | Browse, search and filter | Done |
| 4.13–4.15 | Cart | Done |
| 4.16–4.20 | Orders: place, accept, reject, update status, tracking | Done |
| 4.21 | Wallet | Done; refunds come back as points |
| 4.22–4.23 | Follow and notifications | Done |
| 4.24–4.26 | Custom requests, bids, accept bid | Done; translating bid notes is FYP-II |
| 4.34 | Categories, orders and system settings | Done |
| 4.35 | Moderation of requests and bids | Done; moderation of reviews is FYP-II |
| 4.27 | Chat with translation | Chat about a custom request is done; translation is FYP-II |
| 4.28–4.33 | Classes and booking, ratings, badges, analytics, forecasting | FYP-II |

### Decisions to confirm with the supervisor
- **Item review by the admin.** A new or edited item is hidden until the admin accepts it. The SRS does not ask for this step.
- **Cancelling an order.** The SRS leaves the rules open, so a buyer cannot cancel. A seller can reject before accepting, and what the buyer already paid comes back.
- **Refunds as points.** The SRS says a refund goes back to the wallet. It goes back as wallet points, not as money.
- **Limit on open custom requests per buyer.** Left open in the SRS, so there is no limit.

---

## Tests

```bash
cd server
npm test
```

| Script | Covers |
|---|---|
| `verifyWebsite.js` | Every API address the website calls exists on the server; payment labels |
| `verifyFyp1Accounts.js` | 4.1–4.12, 4.22–4.23, 4.34 |
| `verifyFyp1Orders.js` | 4.13–4.21, 4.24–4.26 |
| `verifyWalletM6.js` | Wallet |
| `verifyPointsAndBidding.js` | Points, accepting a budget, the final choice, chat |
| `verifyFyp1M7M8.js` | Follow, notifications, requests, bids, moderation |

`verifyWebsite.js` needs no database. The others use a temporary in-memory database. None of them read `server/.env`.

The older scripts (`testM2`, `testM3`, `testM4M5`, `testOtp`, `testEmailDetection`, `verifyM1toM6`, `runAuditWorkflow`) use the database in `server/.env`, and `testM2` **deletes and re-creates all data**. Point `MONGO_URI` at an empty test database before running them.

---

## Sample data (`npm run seed`, replaces all existing data)
- 1 admin (from `server/.env`), 5 sellers (3 approved, 1 pending, 1 blocked), 5 buyers
- 7 categories, 24 items
