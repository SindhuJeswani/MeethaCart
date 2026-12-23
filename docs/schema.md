# MeethaCart — Database Schema (FYP-I)

MongoDB with Mongoose. The models in `server/models` are the source of truth; this page describes them. Every collection also has `_id`, `createdAt` and `updatedAt`.

```mermaid
erDiagram
    USER ||--o{ ITEM : "sells"
    CATEGORY ||--o{ ITEM : "groups"
    USER ||--o| CART : "has (buyer)"
    USER ||--o| WALLET : "has"
    USER ||--o{ ORDER : "places / receives"
    ITEM ||--o{ ORDER : "is ordered in"
    USER ||--o{ FOLLOW : "follows / is followed"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ CUSTOM_REQUEST : "posts (buyer)"
    CUSTOM_REQUEST ||--o{ BID : "gets"
    USER ||--o{ BID : "submits (seller)"
    CUSTOM_REQUEST ||--o| ORDER : "becomes"
    CUSTOM_REQUEST ||--o{ CONVERSATION : "is discussed in"
    CONVERSATION ||--o{ MESSAGE : "has"
```

One-time codes (`otps`) are linked by email address, not by user id. `systemsettings` holds a single document.

---

## User (`users`)

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, 2–60 characters |
| `email` | String | Required, unique, lowercase |
| `password` | String | Bcrypt hash; never returned by queries |
| `role` | String | `buyer`, `seller`, `admin` |
| `isVerified` | Boolean | True after the emailed code is confirmed |
| `preferredLanguage` | String | `English` or `Urdu`. Stored now; used by chat translation in FYP-II |
| `phone`, `address`, `avatar` | String | Contact details. For sellers `address` follows `storeAddress`; `avatar` holds the store logo |
| `bakeryName`, `bio`, `storeAddress` | String | Store information; `bio` up to 500 characters |
| `bakeryCategories` | [String] | Category names chosen by the seller |
| `storeInfoSubmittedAt` | Date | When the seller sent the store form |
| `sellerStatus` | String | `pending`, `approved`, `rejected`, `blocked` |
| `rejectionReason`, `approvedAt`, `approvedBy` | String, Date, User | Admin decision |
| `isBlocked`, `blockReason` | Boolean, String | Blocking applies to buyers and sellers |
| `statusBeforeBlock` | String | Restored on unblock |

## One-time code (`otps`)

| Field | Type | Notes |
|---|---|---|
| `email` | String | Who the code was sent to |
| `otpHash` | String | Bcrypt hash; the code itself is never stored |
| `purpose` | String | `signup_verification` or `password_reset`. (`login_2fa` remains in the list for old records; sign-in uses email and password) |
| `attempts` | Number | Locked after 5 wrong tries |
| `expiresAt` | Date | 5 minutes; MongoDB deletes expired codes |
| `resendAvailableAt`, `resendCountLastHour` | Date, Number | 60-second wait; at most 5 per hour |
| `consumed` | Boolean | A code works once |

## Category (`categories`)

`name` (unique, 2–50), `slug` (unique), `description` (up to 300), `image`, `isActive`.

## Item (`items`)

| Field | Type | Notes |
|---|---|---|
| `title`, `description` | String | 3–100 and 10–1200 characters |
| `seller`, `category` | User, Category | Required |
| `price`, `stock` | Number | At least 1 PKR; stock cannot go below 0 |
| `isAvailable` | Boolean | Seller can pause sales |
| `images` | [String] | Uploaded pictures |
| `isEggless`, `preparationTimeHours` | Boolean, Number | |
| `sizes` | [{ `name`, `price` }] | Optional sizes with their own price |
| `flavors`, `allowsCustomization` | [String], Boolean | Order options |
| `approvalStatus` | String | `Pending`, `Approved`, `Rejected`. Buyers see only `Approved` |
| `rejectionReason`, `reviewedBy`, `reviewedAt` | String, User, Date | Admin review |
| `wasPublished` | Boolean | Tells followers "new" or "updated" |

## Cart (`carts`)

One per buyer (`buyer`, unique). `items`: `item`, `itemTitle`, `quantity`, `selectedSize`, `selectedFlavor`, `customizationNote`, `price`.

## Order (`orders`)

| Field | Type | Notes |
|---|---|---|
| `orderNumber` | String | Unique, e.g. `MC-3844-6556` |
| `buyer`, `seller` | User | One order per seller |
| `items` | List | `item`, `name`, `selectedSize`, `selectedFlavor`, `quantity`, `price`, `customizationNote`. Name and price are copied so later edits do not change old orders |
| `totalAmount` | Number | PKR, calculated on the server |
| `deliveryAddress`, `contactNumber`, `note` | String | |
| `paymentMethod` | String | `COD` or `Wallet`; pays what the points do not cover |
| `pointsUsed` | Number | Points paid for this order. 1 point = Rs. 1 |
| `paymentStatus` | String | `Pending`, `Collected`, `Refunded` |
| `status` | String | `Placed`, `Accepted`, `Preparing`, `Ready`, `Completed`, or `Rejected` |
| `statusHistory` | List | `status`, `timestamp`, `note` |
| `rejectionReason` | String | |

## Wallet (`wallets`)

One per user (`user`, unique). `balance` (Rs.) and `points` cannot go below 0. `transactions`: `transactionId`, `type` (`credit`, `debit`, `refund`), `amount`, `unit` (`money` or `points`), `description`, `method`, `orderId`, `orderNumber`, `status`, `createdAt`. No real money is used.

## Follow (`follows`)

`buyer` and `seller`; each pair is unique.

## Notification (`notifications`)

`recipient`, `type`, `title`, `message`, `link`, `isRead`. Types: `order_update`, `new_request`, `new_bid`, `bid_accepted`, `bid_not_selected`, `followed_seller_item`, `account_status`, `moderation`, `wallet`.

## Custom request (`customrequests`)

| Field | Type | Notes |
|---|---|---|
| `buyer` | User | |
| `title`, `description`, `occasion`, `size`, `flavor` | String | Required |
| `budget` | Number | Optional |
| `requiredDate`, `biddingDeadline` | Date | The deadline cannot be after the required date |
| `referenceImages` | [String] | Up to 5 |
| `status` | String | `Open`, `Closed`, `Removed` |
| `acceptedBid`, `convertedOrder` | Bid, Order | Set when a bid is accepted |
| `removalReason` | String | Admin moderation |

## Bid (`bids`)

`request`, `seller`, `price`, `acceptsBudget` (the baker agreed to the buyer's budget), `deliveryTime`, `note`, `images`, `status` (`Active`, `Accepted`, `Not Selected`, `Withdrawn`, `Removed`), `removalReason`. The database allows one `Active` bid per seller and request.

## Chat (`conversations`, `messages`)

A conversation belongs to one `request`, its `buyer` and one `seller`; each request and seller pair is unique. It also keeps `lastMessage`, `lastMessageAt` and `unread` (`buyer`, `seller`). A message has `conversation`, `sender` and `text` (up to 1,000 characters).

## System settings (`systemsettings`)

One document (`key: "global"`): `defaultBiddingDays` (1–60, default 7), `demoWalletMaxTopup` (100–1,000,000, default 100,000), `allowGuestBrowsing` (default on).

---

**FYP-II** adds collections for classes and bookings, and reviews. They do not exist yet.
