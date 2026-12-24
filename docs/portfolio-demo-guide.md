# Quick Pick — Portfolio Demo & Interview Guide

This guide prepares a crisp **3–5 minute live demonstration**, an engineering **architecture walkthrough**, **key technical challenges solved**, and **resume-ready summaries** for **Quick Pick**.

---

## 1. Concise 3–5 Minute Live Demo Script

### Setup Before Recording / Live Walkthrough
1. Start local PostgreSQL (`quickpick` database seeded via `prisma:seed` with 6 cities, 18 shops).
2. Run NestJS API (`npm.cmd --workspace=apps/api run start:dev`) on `http://localhost:4000/api`.
3. Run Next.js Web (`npm.cmd run dev:web`) on `http://localhost:3000`.
4. *(Optional mobile showcase)* Start Customer Mobile (`:8081`) and Merchant Mobile (`--port 8082`) via Expo.

### Beat 1 — Search-First Customer Discovery & Gemini AI Smart Search (0:00–1:30)
1. Open `/` (`Quick Pick Customer Web`): show the **"What are you looking for today?"** headline, Light/Dark toggle, and city selector (`Bengaluru`).
2. Enter: `"I need sourdough and babka from the same shop"` or `"Find a bakery within 5 km"`.
3. Point out:
   - Live Gemini intent badges (`Item / Same-Shop Items`, `Qty`, `Radius: Within 5 km`, `Pickup Window`, `Confidence`).
   - Configurable **Nearby Radius** pills (`1 km`, `3 km`, `5 km`, `10 km`, `All City`) filtering real coordinates via Haversine distance.
   - Same-shop match badge showing only stores stocking every requested item in inventory.
4. *(Mention)* If Gemini is rate-limited or offline, the backend falls back cleanly to a deterministic NLP parser without breaking search or fabricating stock.

### Beat 2 — Real Catalog Browse, Pre-Order & 6-Digit Pickup Pass (1:30–2:30)
1. Click into **Hearth & Crumb Bakehouse** (`/customer/shops/shop-hearth-crumb`).
2. Add **Country Sourdough Boule** to cart; show single-shop cart protection and `localStorage` persistence on refresh.
3. Click Checkout, sign in with seeded customer (`customer@quickpick.local`), select pickup slot, and submit (**Pay at Pickup**).
4. Highlight the **Pre-Order Confirmed** page (`/customer/orders/confirmation`) with the unique **6-digit counter verification code**, and visit `/customer/orders` (`My Orders`) showing status filters and transactional self-service cancellation.

### Beat 3 — Merchant Fulfillment & Counter Verification (2:30–3:30)
1. Open `/merchant` (or **Quick Pick Merchant Mobile**) logged in as `baker@quickpick.local`.
2. Show **Overview metrics** (today's sales, pending/preparing/ready counts), multi-shop switcher, **Shop Profile Edit**, and live order queue auto-refresh (`5s` on Web, `6s` on Mobile).
3. Notice that the customer's **6-digit pickup code is masked as `••••••`** in Merchant views until verified at pickup.
4. Transition order `PENDING -> CONFIRMED -> PREPARING -> READY_FOR_PICKUP`, then enter the 6-digit code in **Pickup Verification** -> order completes to `PICKED_UP` and unmasks code.

### Beat 4 — Platform Governance & Admin Console (3:30–4:15)
1. Open local `/admin` using your development `ADMIN` seed account (or production CLI bootstrap account offline).
2. Show PostgreSQL aggregations (**Pay-at-Pickup Reservation Totals**, shop approval workflow, product moderation, user suspension/reactivation, and 7-day analytics).
3. Emphasize strict RBAC: customers/merchants receive HTTP `403`, and self-service registration cannot assign `ADMIN`.

---

## 2. Architecture Explanation for Interviews

- **Monorepo Layout**: npm workspaces housing five frontend clients (`Customer Web`, `Merchant Web`, `Admin Console` inside `apps/web`, `Customer Mobile` in `apps/mobile`, `Merchant Mobile` in `apps/merchant-mobile`), one NestJS Modular Monolith API (`apps/api`), and shared contracts/validation (`packages/shared-types`, `packages/validation`, `packages/config`).
- **Backend Boundaries (`apps/api`)**: Feature modules (`Auth`, `Users`, `Cities`, `Shops`, `Catalog`, `Orders`, `Admin`, `Ai`, `Health`) backed by PostgreSQL 17 + Prisma 6.
- **Grounded AI Pattern (`AiModule`)**: Gemini (`@google/genai`) **only parses natural language into validated JSON intent** (`productQuery`, `keywords[]`, `requestedItems[]`, `quantity`, `unit`, `radiusKm`, `locationPreference`, `pickupSlotId`). Every shop, price, distance, and stock level comes strictly from parameterized Prisma queries—no AI-generated SQL and no hallucinated catalog entries.
- **Role-Isolated Multi-Client Ecosystem**: Web dashboards + dedicated Customer and Merchant Expo mobile apps share exact TypeScript contracts and order transition state machines (`@quickpick/validation`) without duplicating server business logic.

---

## 3. Key Technical Challenges & Solutions

1. **Preventing Overselling & Concurrent Fulfillment Races**
   - *Challenge*: Simultaneous checkouts or parallel merchant reject / customer cancel clicks could double-decrement or double-restore stock.
   - *Solution*: All order placements (`createOrder`), transitions (`updateOrderStatus`), pickup completions (`verifyPickupByCode`), and cancellations (`cancelCustomerOrder`) run inside **Prisma `$transaction` atomic compare-and-swap updates** (`stockCount: { gte: qty }` and `where: { id, status: currentStatus }`), throwing `409 Conflict` if already transitioned.
2. **Reliable AI Search Without Fabricated Inventory**
   - *Challenge*: Raw LLM outputs can invent prices, leak invalid types, ignore shop approvals, or fail under network quotas.
   - *Solution*: Strict runtime JSON schema parsing + bounds validation in `GeminiIntentService`, paired with a zero-latency deterministic fallback parser (`deterministic-intent.util.ts`) and post-intent Prisma filtering (`APPROVED` shops, `APPROVED` moderation products, open status, Haversine `radiusKm`, and strict all-items intersection for same-shop multi-product requests).
3. **Pickup Code Security & Role Isolation**
   - *Challenge*: Merchants should not preemptively see/mark counter codes picked up, and cross-shop mutations must be impossible.
   - *Solution*: `OrdersService` masks `pickupCode` as `••••••` across all non-completed merchant endpoints, validates shop `ownerId` inside every service method from the JWT payload (`req.user.userId`), and guards customer `CANCELLED` transitions cleanly to `PENDING` / `CONFIRMED`.
4. **Physical Mobile Device Networking Across LAN & Emulators**
   - *Challenge*: `localhost:4000` works in Web browsers but breaks on physical phones over Wi-Fi and Android emulators.
   - *Solution*: Both `apps/mobile` and `apps/merchant-mobile` resolve API base URLs dynamically at runtime via `Constants.expoConfig.hostUri` (deriving the host LAN IP automatically for Expo Go, `10.0.2.2` for Android emulators, and preserving explicit production URLs).
5. **Historical Order Integrity vs. Merchant Catalog Removal (`onDelete: Restrict`)**
   - *Challenge*: Allowing hard deletion of products referenced by past customer orders would violate relational integrity or erase historical receipts and analytics.
   - *Solution*: `OrderItem` references `Product` with `onDelete: Restrict` in PostgreSQL; merchants hide discontinued items via soft availability toggling (`isAvailable: false` via `PATCH /api/products/:id`) instead of hard deletion.

---

## 4. Resume-Ready Project Summary & Bullets

### Portfolio / Project Summary
> **Quick Pick — AI-Assisted Neighborhood Shop Discovery & Express Pickup Platform**
> Full-stack monorepo marketplace connecting neighborhood shoppers, local merchants, and platform admins across Web (Next.js 16) and dual Mobile apps (React Native + Expo SDK 58), backed by NestJS, PostgreSQL/Prisma, and Gemini AI structured intent search.

### Resume Bullet Options
- **Architected a 6-workspace full-stack monorepo** (NestJS 11, PostgreSQL/Prisma, Next.js 16, and two Expo SDK 58 React Native apps) sharing TypeScript DTOs and order lifecycle state machines across Customer, Merchant, and Admin workflows.
- **Built grounded Gemini AI smart search** (`@google/genai`) with strict schema validation and deterministic NLP fallback, supporting `1–10 km` Haversine radius filtering and multi-item same-shop matching over live PostgreSQL inventory.
- **Implemented race-safe order & pickup verification workflows** inside atomic Prisma transactions with masked 6-digit OTP verification, transactional stock restoration on rejection/cancellation, and JWT + role/ownership RBAC across all API endpoints.
- **Established automated E2E QA and security hardening** spanning 88 Jest unit/integration assertions, 6 Playwright suites across Web and Expo Web bundles, fail-fast production config guards, rate limiting, and structured JSON request logging.
