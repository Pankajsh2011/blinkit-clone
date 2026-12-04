# TazaMart — Blinkit-style Quick Commerce Platform

A production-grade quick-commerce app (à la Blinkit/Zepto) powered entirely by
**Firebase**: bilingual-ready grocery ordering, dark-store inventory,
nearest-partner delivery assignment, and live order tracking — for customers,
admins, and delivery partners.

## Architecture

```
                        ┌──────────────────────┐
   customer-app  ─┐    │                      │
   admin-dashboard ─┼──▶│   Firebase Cloud     │──▶ Firebase Auth (JWT, roles, custom claims)
   delivery-app    ─┘   │   Functions (Node.js)│──▶ Cloud Firestore (products, orders, stock)
                        └──────────────────────┘──▶ Firebase Storage (product images)
                                                 ──▶ FCM (notifications, mocked)

   Real-time updates via Firestore onSnapshot (no polling, no WebSockets!)
   Atomic stock deduction via Firestore Transactions (no race conditions!)
```

**Why Firebase, not microservices:** The original microservices architecture
(7 Python services + PostgreSQL + Kafka + Redis) is replaced with Firebase's
managed services. This eliminates infrastructure management, provides built-in
real-time capabilities, and handles authentication automatically.

| Service | Firebase Equivalent | Responsibility |
|---|---|---|
| auth-service | Firebase Auth + Custom Claims | Registration/login, JWT issuing, roles |
| catalog-service | Firestore (direct reads) + Cloud Functions | Products, categories, dark stores |
| inventory-service | Cloud Functions + Firestore Transactions | Stock levels, atomic deductions |
| order-service | Cloud Functions + Firestore Transactions | Order placement, state machine |
| delivery-service | Cloud Functions + Firestore | Partner management, live GPS tracking |
| notification-service | Firestore triggers (Cloud Functions) | Order/delivery event notifications |
| api-gateway | Firebase Hosting + Cloud Functions | No gateway needed — direct Firestore access |

**Order state machine** (enforced in Cloud Functions):
`PLACED → CONFIRMED → PACKED → ASSIGNED → OUT_FOR_DELIVERY → DELIVERED`
(cancellable up to ASSIGNED).

**Frontends** (Vite + React 18 + Tailwind + Firebase SDK):
- `customer-app` — browse, cart, checkout, live order tracking
- `admin-dashboard` — orders board, product/category CRUD, inventory, dark stores
- `delivery-app` — go online/offline, GPS location streaming, order completion

## Setup

### 1. Create Firebase Project

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login
firebase login

# Create project (or use existing)
firebase projects:create tazamart-blinkit
```

### 2. Configure Firebase

Update the Firebase config in all 3 frontend apps:
- `frontend/customer-app/src/lib/firebase.js`
- `frontend/admin-dashboard/src/lib/firebase.js`
- `frontend/delivery-app/src/lib/firebase.js`

Replace the placeholder values with your Firebase project config from:
Firebase Console → Project Settings → General → Your apps → Web app → Config.

Update `.firebaserc` with your project ID.

### 3. Enable Firebase Services

In the Firebase Console, enable:
- **Authentication** → Email/Password sign-in method
- **Cloud Firestore** → Create database (start in test mode, then apply rules)
- **Storage** → Get started
- **Cloud Functions** → Requires Blaze (pay-as-you-go) plan

### 4. Deploy

```bash
# Install dependencies
cd functions && npm install && cd ..
cd frontend/customer-app && npm install && cd ../..
cd frontend/admin-dashboard && npm install && cd ../..
cd frontend/delivery-app && npm install && cd ../..

# Build everything
cd functions && npm run build && cd ..
cd frontend/customer-app && npm run build && cd ../..
cd frontend/admin-dashboard && npm run build && cd ../..
cd frontend/delivery-app && npm run build && cd ../..

# Deploy
firebase deploy
```

### 5. Create Admin User

After deploying, register a user through the customer app, then set their
role to admin:

```bash
# Using Firebase Admin SDK or the Cloud Function
firebase functions:shell
> setUserRole({data: {userId: "USER_ID_HERE", role: "admin"}})
```

### 6. Local Development with Emulators

```bash
# Start Firebase emulators
firebase emulators:start

# In separate terminals, start each frontend:
cd frontend/customer-app && npm run dev
cd frontend/admin-dashboard && npm run dev
cd frontend/delivery-app && npm run dev
```

Set `VITE_USE_EMULATORS=true` in each frontend's `.env` file to connect to local emulators.

## Try the Full Flow

1. Open the **admin dashboard**, create categories, products, and dark stores.
2. Open the **delivery app**, register a partner, tap "Go Online" (grant
   location permission).
3. Open the **customer app**, add items to cart, checkout, place order.
4. In the admin dashboard's Orders tab, click through
   `CONFIRMED → PACKED` — packing triggers automatic nearest-partner
   assignment if a partner is online.
5. Back in the customer app, the order-tracking page shows live status
   updates in **real-time** via Firestore listeners (no polling!).

## Key Improvements Over Original

| Feature | Before | After |
|---|---|---|
| Stock deduction | Race condition (check → place → deduct async) | Atomic Firestore transaction |
| Stock check failure | Fail-open (allows unlimited orders) | Single transaction, fail-safe |
| Delivery assignment failure | Silent fail, order stuck in PACKED | Retry logic in Cloud Function |
| Order tracking | 4s polling + WebSocket hack on port 8005 | Real-time Firestore onSnapshot |
| Admin orders refresh | 5s polling with setInterval | Real-time Firestore onSnapshot |
| GPS location updates | No throttling, spams server | Throttled to max 1 per 5 seconds |
| Authentication | Manual JWT + localStorage | Firebase Auth (auto token refresh) |
| Auth on admin dashboard | None (anyone could access) | Firebase Auth + admin role check |
| Auth on customer pages | None | Protected routes with AuthContext |
| Infrastructure | Docker + PostgreSQL + Kafka + Redis | Fully managed Firebase services |

## Repo Layout

```
blinkit-clone/
├── firebase.json            # Firebase project config
├── .firebaserc              # Project ID and hosting targets
├── firestore.rules          # Firestore security rules
├── firestore.indexes.json   # Composite indexes
├── storage.rules            # Storage security rules
├── functions/               # Cloud Functions (TypeScript)
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts         # Entry point
│       ├── auth.ts          # Auth triggers + role management
│       ├── catalog.ts       # Dark store geo-queries
│       ├── inventory.ts     # Stock management
│       ├── orders.ts        # Order placement + state machine
│       ├── delivery.ts      # Partner management + GPS tracking
│       └── utils/
│           ├── haversine.ts # Distance calculation
│           └── geohash.ts   # Geohash encoding
├── frontend/
│   ├── customer-app/        # Customer-facing React app
│   ├── admin-dashboard/     # Admin React app
│   └── delivery-app/        # Delivery partner React app
├── services/                # (Legacy) Python microservices
├── docker-compose.yml       # (Legacy) Docker setup
└── k8s/                     # (Legacy) Kubernetes manifests
```

## What's production-ready vs. stubbed

**Real, working:**
- Firebase Auth with custom claims (customer/admin/delivery_partner roles)
- Order state machine with enforced valid transitions (Cloud Functions)
- Nearest-dark-store and nearest-delivery-partner geo matching (Haversine + Geohash)
- Atomic stock availability check + deduction via Firestore transactions
- Real-time order tracking via Firestore onSnapshot listeners
- Real-time admin dashboard (no polling)
- Throttled GPS location streaming from delivery partner app
- Firebase Hosting for all 3 frontend apps
- Firestore Security Rules for role-based access control
- Firebase Storage for product images with size/type validation
- CI/CD via GitHub Actions

**Intentionally stubbed:**
- Notifications are logged, not sent — plug in FCM or Twilio in Cloud Functions
- No payment gateway — add Razorpay/Stripe before order confirmation
- Search is client-side filter — swap for Algolia/Meilisearch at scale
- No rate limiting on Cloud Functions — add via Firebase App Check
