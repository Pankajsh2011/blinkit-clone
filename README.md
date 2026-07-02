# TazaMart — Blinkit-style Quick Commerce Platform

A production-grade, microservices-based clone of a quick-commerce app (à la
Blinkit/Zepto): bilingual-ready grocery ordering, dark-store inventory,
nearest-partner delivery assignment, and live order tracking — for customers,
admins, and delivery partners.

## Architecture

```
                        ┌─────────────────┐
   customer-app  ─┐     │                 │
   admin-dashboard ─┼──▶│   API Gateway   │──▶ auth-service (JWT, roles)
   delivery-app    ─┘   │   (port 8000)   │──▶ catalog-service (products, dark stores)
                        └─────────────────┘──▶ inventory-service (stock, low-stock alerts)
                                             ──▶ order-service (cart→order state machine)
                                             ──▶ delivery-service (assignment, live GPS via WS)

   order-service ──Kafka──▶ notification-service (order/delivery events → SMS/push, mocked)
   inventory-service ──Kafka──▶ notification-service (low-stock alerts)

   Postgres (1 DB per service) · Redis (cache/session) · Kafka+Zookeeper (events)
```

**Why microservices, not a monolith:** each service owns its own database and
scales independently — inventory-service takes the write-heavy stock-deduction
load, delivery-service holds the WebSocket connections, order-service is the
orchestrator. Services talk to each other over HTTP (sync, e.g. order→inventory
stock check) and Kafka (async, e.g. order placed → notify customer).

| Service | Port | Responsibility |
|---|---|---|
| api-gateway | 8000 | Single entry point, JWT verification, request routing |
| auth-service | 8001 | Registration/login, JWT issuing, roles (customer/admin/delivery_partner) |
| catalog-service | 8002 | Products, categories, dark stores, nearest-store geo lookup |
| inventory-service | 8003 | Per-store stock levels, availability checks, low-stock Kafka events |
| order-service | 8004 | Cart→order placement, order state machine, orchestrates inventory+delivery |
| delivery-service | 8005 | Partner registration, nearest-partner assignment, live GPS via WebSocket |
| notification-service | — | Kafka consumer → SMS/push (mocked; swap in Twilio/MSG91/FCM) |

**Order state machine** (enforced in order-service):
`PLACED → CONFIRMED → PACKED → ASSIGNED → OUT_FOR_DELIVERY → DELIVERED`
(cancellable up to ASSIGNED).

**Frontends** (Vite + React 18 + Tailwind):
- `customer-app` (:3000) — browse, cart, checkout, live order tracking
- `admin-dashboard` (:3001) — orders board, product/category CRUD, inventory, dark stores
- `delivery-app` (:3002) — go online/offline, streams device GPS to delivery-service

## Run locally

```bash
docker compose up --build
```

This starts Postgres, Redis, Kafka+Zookeeper, all 6 backend services, the
API gateway, and all 3 frontends.

- Customer app: http://localhost:3000
- Admin dashboard: http://localhost:3001
- Delivery partner app: http://localhost:3002
- API gateway: http://localhost:8000 (try `GET /health`)

### Seed demo data

Once containers are up:
```bash
bash infra/seed_demo_data.sh
```
This creates one dark store (Bandra, Mumbai coords), one category, one
product, and stock — enough to place a real order end-to-end. Add more via
the admin dashboard.

### Try the full flow

1. Open the **admin dashboard**, add a couple more products/categories.
2. Open the **delivery app**, register a partner, tap "Go Online" (grant
   location permission — the browser needs HTTPS or localhost for GPS).
3. Open the **customer app**, add items to cart, checkout (default lat/lng
   match the seeded Bandra store), place order.
4. In the admin dashboard's Orders tab, click through
   `CONFIRMED → PACKED` — packing triggers automatic nearest-partner
   assignment if a partner is online.
5. Back in the customer app, the order-tracking page shows live status and
   (once assigned) the partner's live location over WebSocket.

## Kubernetes

`k8s/` has namespace, ConfigMap/Secret, and Deployment+Service+HPA manifests
for every service, plus an Ingress for the gateway. Build and push images
first, then:
```bash
kubectl apply -f k8s/
```
Update the `image:` fields in `k8s/*.yaml` to point at your registry.

## What's production-ready vs. stubbed

**Real, working:**
- JWT auth with roles, password hashing (bcrypt)
- Order state machine with enforced valid transitions
- Nearest-dark-store and nearest-delivery-partner geo matching (haversine)
- Stock availability check before order confirmation + atomic-ish deduction
- Kafka event bus wired through inventory/order/delivery → notifications
- Live GPS tracking via WebSocket (delivery-app → delivery-service → customer-app)
- Dockerized every service + Compose network + K8s manifests with HPA

**Intentionally stubbed (swap in for real production use):**
- Notification sending is logged, not actually sent — plug in Twilio/MSG91 (SMS)
  or FCM (push) in `services/notification-service/app/consumer.py`
- No payment gateway integration (Razorpay/Stripe would sit in front of
  `order-service`'s `place_order`, confirming payment before status flips to CONFIRMED)
- TRAI/DPDP 2023 compliance (DND scrubbing, consent logging, data residency)
  is not implemented — needs a dedicated compliance layer before handling
  real user PII/phone numbers at scale
- No rate limiting/API-key management on the gateway
- Postgres is single-instance per service; add read replicas / connection
  pooling (PgBouncer) before real load
- Search is a simple `ILIKE` — swap for Elasticsearch/Meilisearch at scale

## Repo layout

```
blinkit-clone/
├── docker-compose.yml
├── k8s/                     # namespace, configmap, deployments, HPA, ingress
├── infra/
│   ├── postgres/init-multi-db.sh
│   ├── kafka/topics.md
│   └── seed_demo_data.sh
├── services/
│   ├── api-gateway/
│   ├── auth-service/
│   ├── catalog-service/
│   ├── inventory-service/
│   ├── order-service/
│   ├── delivery-service/
│   └── notification-service/
└── frontend/
    ├── customer-app/
    ├── admin-dashboard/
    └── delivery-app/
```
