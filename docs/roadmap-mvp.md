# Quick Pick — 2–3 Day MVP Development Roadmap

> **Goal:** Deliver a working, end-to-end, honest MVP of Quick Pick across Web, Mobile, and Backend without fake stubs or premature infrastructure.

---

## Scope & Quality Principles

- **Real persistence only:** Every user, shop, product, and pre-order lives in PostgreSQL via Prisma.
- **End-to-end thin slices:** Prioritize a complete working pre-order + pickup loop over half-built secondary screens.
- **No Docker:** All services run directly on local Windows host tooling (`Node.js`, `PostgreSQL 17`).
- **Backend-only AI:** Gemini API calls live exclusively in `apps/api`.

---

## Day 1 — Foundation, Database & Core Backend API

### Objectives
Stand up the monorepo workspace, PostgreSQL database, shared contracts, and core NestJS Modular Monolith APIs.

### Deliverables
1. **Monorepo & Workspace Setup**
   - Initialize root `package.json` with npm workspaces (`apps/*`, `packages/*`) and `tsconfig.base.json`.
   - Create `packages/shared-types` (roles, order status enums, API response/DTO contracts) and `packages/validation`.
2. **PostgreSQL & Prisma Setup (`apps/api`)**
   - Configure local PostgreSQL database (`quickpick`) with UTF-8 encoding (`PGCLIENTENCODING=UTF8` on Windows) and `.env`.
   - Author `prisma/schema.prisma` (`City`, `User`, `Shop`, `Product`, `Order`, `OrderItem`).
   - Run initial & additive Prisma migrations and `prisma/seed.ts` (5 cities, Admin/Merchant/Customer accounts, 6 shops, 17 products).
3. **NestJS Core Modules**
   - `health`: `GET /health` checking API + PostgreSQL connectivity.
   - `auth` & `users`: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, JWT + `@Roles(...)` guard.
   - `shops`: Create shop (Merchant), `GET /shops/nearby?lat=&lng=&radiusKm=` (public, approved & open shops sorted by distance), `GET /shops/:id`.
   - `catalog`: CRUD products scoped to merchant's shop.
   - `orders`: `POST /orders` (transactional validation + server-side total + pickup code generation), `GET /orders/my`, `GET /merchant/orders`, `PATCH /orders/:id/status` (strict state transitions + pickup code verification).
   - `admin`: `GET /admin/shops`, `PATCH /admin/shops/:id/status` (`APPROVED` / `SUSPENDED`).

### Day 1 Exit Criteria
- `GET /health` returns DB OK.
- Seeded customer can log in, query nearby shops, place an order, and seeded merchant can advance it to `PICKED_UP` via API requests.

---

## Day 2 — Role-Based Web Application & Backend Gemini AI

### Objectives
Build the unified Next.js + Tailwind CSS web platform covering Customer, Merchant, and Admin workflows, plus backend-only Gemini AI integration.

### Deliverables
1. **Backend Gemini AI Module (`apps/api/src/modules/ai`)**
   - Install `@google/genai` in `apps/api` only.
   - `POST /ai/search-intent`: Parses natural-language customer queries into structured shop/product search filters (with deterministic fallback if unavailable).
   - `POST /ai/merchant/describe-product`: Generates concise product descriptions for merchants creating inventory items.
2. **Web Shell & Auth (`apps/web`)**
   - Shared API client, JWT session management, and role-based route protection.
   - Clean, responsive Tailwind UI system.
3. **Customer Web Area**
   - Nearby shop discovery using Browser `navigator.geolocation` (plus manual fallback coordinates/city center for desktop testing).
   - AI-assisted search bar wired to `/ai/search-intent` + SQL filtering.
   - Shop detail & product catalog page with cart and pickup window selection.
   - Pre-order confirmation & active orders page displaying the pickup code.
4. **Merchant Web Area**
   - Live incoming pre-orders queue with status transition buttons (`Confirm`, `Preparing`, `Ready for Pickup`, `Complete Pickup` with pickup code check).
   - Product catalog manager (create/edit/toggle availability + AI description helper).
5. **Admin Web Area**
   - Pending & active shop directory with `Approve` / `Suspend` actions and live order/shop summary counts from PostgreSQL.

### Day 2 Exit Criteria
- Full browser-based end-to-end flow works: Customer places pre-order -> Merchant prepares and marks ready -> Pickup code verified -> Admin approves a newly registered shop.

---

## Day 3 — Mobile App (Customer + Merchant) & MVP Hardening

### Objectives
Deliver the React Native + Expo mobile app for both Customer and Merchant experiences, verify cross-platform sync against the NestJS API, and harden the codebase.

### Deliverables
1. **Expo App Foundation (`apps/mobile`)**
   - Expo Router setup with TypeScript, secure token persistence (`expo-secure-store`), and typed API client pointing to `apps/api`.
   - Login / Registration screens with role-aware routing.
2. **Customer Mobile Experience**
   - `expo-location` permission flow & nearby shops list sorted by distance.
   - Shop catalog, cart, and pre-order submission.
   - Pickup Pass screen showing order status and prominent pickup code.
3. **Merchant Mobile Experience**
   - Mobile order queue showing incoming and ready orders.
   - One-tap status progression (`CONFIRMED` -> `PREPARING` -> `READY_FOR_PICKUP` -> `PICKED_UP` via pickup code entry).
   - Quick item availability toggle (`In Stock` / `Out of Stock`).
4. **Verification, Testing & Documentation Polish**
   - Unit/integration tests for critical backend invariants (order total calculation, state machine transitions, ownership/RBAC guards).
   - Verify clean build (`tsc`, `next build`, `nest build`, Expo typecheck).
   - Update `README.md` with verified run/test commands.

### Day 3 Exit Criteria
- Customer on mobile can place a pre-order that immediately appears in the Merchant web/mobile queue; Merchant updates reflect in Customer's order status; all builds and core tests pass.
