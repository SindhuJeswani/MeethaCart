# MeethaCart — REST API (FYP-I)

Base URL: `http://localhost:5000/api`. Requirement numbers refer to `MeethaCart_SRS_FINAL.pdf`.

**Conventions**

- Every reply is JSON with `success` (true/false) and, on failure, a `message` that can be shown to the user.
- Signed-in calls send `Authorization: Bearer <token>`.
- `400` invalid input · `401` not signed in or session expired · `403` not allowed (wrong role, blocked, awaiting approval) · `404` not found · `500` server error.
- Blocked, pending and rejected accounts are refused on every request, not only at sign-in.
- *Guest\** means no sign-in is needed while the admin setting **Allow guest browsing** is on.
- Uploaded pictures: JPG, PNG or WebP, up to 5 MB each.

---

## 1. Accounts (4.1–4.3, 4.8)

| Method and path | Who | What it does |
|---|---|---|
| `POST /auth/register` | Public | Creates an unverified account and emails a 6-digit code |
| `POST /auth/verify-otp` | Public | Confirms the code, marks the account verified, returns `onboardingToken` (valid 1 hour, **not** a session) |
| `POST /auth/complete-profile` | `onboardingToken` | Second sign-up step (see below) |
| `POST /auth/login` | Public | Email and password. Returns `token` and `user` |
| `POST /auth/resend-otp` | Public | `email`, `purpose`: `signup_verification` or `password_reset`. 60-second wait, 5 per hour |
| `POST /auth/forgot-password` | Public | Emails a reset code |
| `POST /auth/reset-password` | Public | `email`, `otp`, `newPassword` |
| `GET /users/me` | Signed in | Own profile |
| `PUT /users/profile` | Signed in | Name, phone, address, `preferredLanguage`; sellers also store name, description, address, `bakeryCategories`, `logo` (multipart) |

**Register body**

```json
{
  "name": "Ayesha Khan",
  "email": "ayesha@example.com",
  "phone": "03001234567",
  "password": "at least 8 characters",
  "confirmPassword": "same again",
  "role": "seller",
  "preferredLanguage": "Urdu",
  "termsAgreed": true
}
```

`role` is `buyer` or `seller`; `preferredLanguage` is `English` or `Urdu`.

**Complete profile**

- Buyer: `address`. The buyer can now sign in.
- Seller (multipart): `bakeryName`, `bio`, `storeAddress`, `bakeryCategories` (names from `GET /categories`), optional `logo`. The request goes to the admin; the seller can sign in after approval.

The field `devOtp` appears in replies only when `EMAIL_MODE=dev`, where no email is sent. With real email the code is only in the inbox.

---

## 2. Categories, items and stores (4.9–4.12)

| Method and path | Who | What it does |
|---|---|---|
| `GET /categories` | Public | Active categories |
| `GET /items` | Guest\* | Approved items of approved sellers. Filters below |
| `GET /items/:id` | Guest\* | One item |
| `GET /items/seller/my-items` | Seller | Own items in every state |
| `POST /items` | Approved seller | New item (multipart, `images`). Starts as `Pending` |
| `PUT /items/:id` | Owner | Edit. The item goes back to `Pending` until the admin accepts it |
| `PATCH /items/:id/availability` | Owner | Pause or resume sales, without a new review |
| `DELETE /items/:id` | Owner | Delete |
| `GET /users/sellers` | Guest\* | Names of approved sellers, for the seller filter |
| `GET /users/seller/:id` | Guest\* | Public store page |

**Item filters:** `search`, `category` (id or slug), `seller` (id), `minPrice`, `maxPrice`, `isEggless=true`, `availability=all` (also show sold-out and paused items), `sort` (`newest`, `price_asc`, `price_desc`), `page`, `limit`.

---

## 3. Cart and orders (4.13–4.20)

| Method and path | Who | What it does |
|---|---|---|
| `GET /cart` | Buyer | Cart with current prices and availability |
| `POST /cart/items` | Buyer | `itemId`, `quantity`, optional `selectedSize`, `selectedFlavor`, `customizationNote` |
| `PUT /cart/items/:id` | Buyer | Change quantity or options |
| `DELETE /cart/items/:id` · `DELETE /cart` | Buyer | Remove one line · empty the cart |
| `POST /orders` | Buyer | `deliveryAddress`, `contactNumber`, `note`, `paymentMethod` (`COD` or `Wallet`), optional `pointsToUse`. One order per seller |
| `GET /orders/my-orders` | Buyer | Order history |
| `GET /orders/seller/my-orders` | Seller | Received orders |
| `GET /orders/:id` | Buyer, seller or admin of that order | Details with status history |
| `PATCH /orders/:id/accept` | Seller | `Placed` → `Accepted` |
| `PATCH /orders/:id/reject` | Seller | `reason` required. Stock returns; wallet money and points already paid come back as points |
| `PATCH /orders/:id/status` | Seller | `nextStatus`: `Accepted` → `Preparing` → `Ready` → `Completed`, one step at a time |

Placing an order is all-or-nothing: if any part fails, stock, wallet and cart are put back.

---

## 4. Wallet (4.21)

| Method and path | Who | What it does |
|---|---|---|
| `GET /wallet` | Buyer, seller | `balance` (Rs.), `points` and transactions |
| `POST /wallet/topup` | Buyer | `amount`, `method`. Limited by the admin setting. No real money |

**Points.** 1 point is worth Rs. 1. A buyer gets points when a paid order is rejected and can use them for all or part of a later order (`pointsToUse`). Points are taken first; `paymentMethod` pays the rest. When the order is completed, the baker gets the points part as wallet money.

---

## 5. Follow and notifications (4.22–4.23)

| Method and path | Who | What it does |
|---|---|---|
| `POST /follows/:sellerId` · `DELETE /follows/:sellerId` | Buyer | Follow · unfollow |
| `GET /follows/my-following` · `GET /follows/status/:sellerId` | Buyer | Followed sellers · whether this one is followed |
| `GET /follows/count/:sellerId` | Public | Follower count |
| `GET /notifications` | Signed in | List and `unreadCount` |
| `PATCH /notifications/:id/read` · `PATCH /notifications/read-all` | Signed in | Mark as read |

**Live updates (Socket.IO, same host and port).** Connect with `auth: { token }`.

| Event | Sent when |
|---|---|
| `notification:new` | A notification is saved for this user |
| `chat:message` | A chat message is saved; sent to both people in the chat. `chatId`, `message`, `from`, `requestTitle` |
| `account:blocked` | The admin blocks this user; the connection is then closed |

---

## 6. Custom requests and bids (4.24–4.26)

| Method and path | Who | What it does |
|---|---|---|
| `POST /custom-requests` | Buyer | `title`, `description`, `occasion`, `size`, `flavor`, `requiredDate`, optional `budget` and `biddingDeadline`, up to 5 `images` |
| `GET /custom-requests/my-requests` | Buyer | Own requests with their bids and chats |
| `PATCH /custom-requests/:id` · `PATCH /custom-requests/:id/close` | Buyer | Edit · close |
| `GET /custom-requests/open` | Seller | Open requests |
| `POST /custom-requests/:id/bids` | Approved seller | Own price: `price`, `deliveryTime`, `note`, optional `images`. Accept the buyer's budget: `acceptsBudget: true` and the `budget` the baker saw (409 if it has changed). One active bid per request |
| `DELETE /custom-requests/:id/bids/:bidId` | Seller | Withdraw a bid |
| `POST /custom-requests/:id/bids/:bidId/accept` | Buyer | The final choice. `deliveryAddress`, `contactNumber`, `note`, `paymentMethod`, optional `pointsToUse`. Creates the order and closes the request |

Requests close by themselves when the bidding deadline passes.

### Chat about a request (first part of 4.27)

One chat per request and baker. Only those two people can read it.

| Method and path | Who | What it does |
|---|---|---|
| `POST /chats` | Buyer, approved seller | Open the chat: `requestId`, and `sellerId` when the buyer opens it |
| `GET /chats` · `GET /chats/unread` | Buyer, seller | Own chats, newest first · number of unread messages |
| `GET /chats/:id` | The two people | Messages; `?before=<message id>` loads older ones |
| `POST /chats/:id/messages` | The two people | `text`, up to 1,000 characters |
| `PATCH /chats/:id/read` | The two people | Mark as read |

Both can write while the request is open. After that, only the buyer and the chosen baker can.

---

## 7. Admin (4.4–4.7, 4.34–4.35)

All need the `admin` role.

| Method and path | What it does |
|---|---|
| `GET /admin/metrics` | Dashboard counts |
| `GET /admin/sellers?status=` · `GET /admin/sellers/:id` | Sellers · one seller with real sales figures |
| `PATCH /admin/sellers/:id/status` | `status`: `approved`, `rejected` or `blocked`. `reason` is required to reject or block |
| `GET /admin/users` | Users; `role`, `search`, `status`, `page`, `limit` |
| `PATCH /admin/users/:id/block` · `PATCH /admin/users/:id/unblock` | Block (`reason` required) · unblock, which restores the earlier status |
| `PATCH /admin/users/:id/role` · `DELETE /admin/users/:id` | Change buyer/seller role · delete |
| `GET /admin/items` · `PATCH /admin/items/:id/accept` · `PATCH /admin/items/:id/reject` | Item reviews (`reason` required to reject) |
| `GET /admin/orders` | All orders; `status`, `seller`, `buyer`, `date`, `startDate`, `endDate` |
| `GET /admin/moderation` | Requests and bids; `search` |
| `PATCH /admin/moderation/requests/:id/remove` · `PATCH /admin/moderation/bids/:id/remove` | Remove (`reason` required) |
| `GET /admin/settings` · `PUT /admin/settings` | `defaultBiddingDays`, `demoWalletMaxTopup`, `allowGuestBrowsing` |
| `GET /categories/admin/all` · `POST /categories` · `PUT /categories/:id` · `DELETE /categories/:id` | Manage categories; one in use cannot be deleted |

`GET /settings/public` (no sign-in) returns the three settings the website needs.
