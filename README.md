# Quick Pick (`quickpick-platform`)

**QuickPick — AI-assisted local shop discovery and pre-order pickup platform**

**Quick Pick** is a local-shop pre-order and pickup platform built around neighborhood retail. Customers discover nearby approved shops, use natural-language Gemini AI smart search (with deterministic local fallback), reserve in-stock items for a chosen pickup window (Pay at Pickup), and collect orders using a 6-digit pickup verification code. Merchants manage queues, fulfillment transitions, counter pickup verification, inventory, and open/closed status across both Web and Mobile. Administrators govern shop approvals, account status, product moderation, and platform analytics.

> **Current Project Stage:** Portfolio-complete full-stack platform across NestJS API, PostgreSQL + Prisma, Next.js Web (Customer, Merchant, Admin), Customer Expo App, and Merchant Expo App.

---

## Applications

1. **Customer Website** (`apps/web`: `/`, `/customer`, `/customer/shops/[id]`, `/customer/orders`, `/customer/orders/confirmation`) — Search-first discovery, Gemini Smart Search + deterministic fallback with configurable 1–10 km nearby radius & same-shop multi-product matching, city/geolocation filtering, persistent cart, pickup slot checkout, order history, self-service cancellation, and 6-digit pickup pass.
2. **Merchant Website** (`apps/web/merchant`) — Shop onboarding & profile editing (`POST /api/shops`, `PATCH /api/shops/:id`), live 20-second order queue auto-refresh, order status transitions (`PENDING -> CONFIRMED -> PREPARING -> READY_FOR_PICKUP -> PICKED_UP`), counter pickup verification, catalog CRUD, and store open/closed toggle.
3. **Admin Console** (`apps/web/admin`) — PostgreSQL-backed overview metrics, shop approval/suspension/rejection, customer & merchant account governance, order oversight, product moderation, and pay-at-pickup analytics.
4. **Customer Mobile App** (`apps/mobile`) — Dedicated Expo React Native customer app with search-first home, `expo-location` GPS discovery, Gemini Smart Search (radius & same-shop bundle support), shop catalogs with product imagery, cart, pay-at-pickup checkout, `expo-secure-store` JWT persistence, order history & self-service cancellation, vector tab navigation, and Light/Dark themes.
5. **Merchant Mobile App** (`apps/merchant-mobile`) — Dedicated Expo React Native partner app with strict `MERCHANT`-role login gate, shop creation onboarding & profile editor, multi-shop switching, 20-second active order queue polling, daily metrics, order acceptance/preparation workflow, 6-digit pickup code verification, product/stock CRUD modal, store open/closed toggle, vector tab navigation, and Light/Dark themes.
6. **Backend API** (`apps/api`) — NestJS Modular Monolith with Prisma ORM (`postgresql`), JWT + `@Roles(...)` RBAC, atomic stock/order transactions (including `PATCH /api/orders/:id/cancel`), shop ownership governance (`PATCH /api/shops/:id`), Swagger OpenAPI (`/api/docs`), backend-only `@google/genai` smart search (`POST /api/ai/smart-search`), and sliding-window rate limiting on auth/pickup/AI endpoints.

---

## Confirmed Technology Stack

- **Web:** Next.js 15 + TypeScript + Tailwind CSS
- **Customer & Merchant Mobile:** React Native + Expo (`~52`) + Expo Router + TypeScript
- **Backend:** NestJS + TypeScript (Modular Monolith)
- **Database:** PostgreSQL (`17.x`, native local host setup without Docker for MVP)
- **ORM:** Prisma (`@prisma/client` `6.x`)
- **AI:** Google Gemini API (`@google/genai`, strictly backend-only)
- **Location:** Browser `navigator.geolocation` (`apps/web`) & `expo-location` (`apps/mobile`)
- **Version Control:** Git + GitHub

---

## Monorepo Structure

```text
QuickPick/
├── apps/
│   ├── api/              # NestJS Modular Monolith + Prisma + Gemini AI
│   ├── web/              # Next.js Web (Customer, Merchant, Admin)
│   ├── mobile/           # Expo Customer Mobile App
│   └── merchant-mobile/  # Expo Merchant Mobile App
├── packages/
│   ├── shared-types/     # Shared TypeScript DTOs, enums, and API contracts
│   ├── validation/       # Shared transition matrix & validation helpers
│   └── config/           # Shared tsconfig bases
├── docs/
│   ├── architecture.md   # System architecture, module boundaries, schema
│   └── roadmap-mvp.md    # MVP sprint progression & verification notes
└── README.md
```

---

## Documentation

- [Project Architecture](docs/architecture.md)
- [MVP Development Roadmap](docs/roadmap-mvp.md)

---

## Environment & Security Rules

- **Secrets isolation:** `DATABASE_URL`, `JWT_SECRET`, and `GEMINI_API_KEY` live exclusively in `apps/api/.env` (never in `apps/web`, `apps/mobile`, or `apps/merchant-mobile`).
- **Template files only:** Only `.env.example` files are tracked in Git (`apps/api/.env.example`, `apps/web/.env.example`, `apps/mobile/.env.example`, `apps/merchant-mobile/.env.example`).
- **Fail-fast production JWT secret:** In `NODE_ENV=production`, the API refuses to start if `JWT_SECRET` is missing, shorter than 16 characters, or set to a default placeholder.
- **Unverified pickup code privacy:** Merchant order endpoints mask customer `pickupCode` as `••••••` until `PICKED_UP` is completed via counter verification.
- **Pay-at-Pickup model:** Quick Pick currently settles payment in-store at pickup (`totalMinor` tracks reservation totals; no online payment gateway is integrated yet).

---

## Local Prerequisites & Setup (Windows)

### Verified Local Tooling
- **Node.js:** `v24.21.0`
- **npm:** `11.19.0` (use `npm.cmd` / `npx.cmd` in PowerShell if execution policy blocks `.ps1` wrappers)
- **PostgreSQL:** `17.11` (e.g. `C:\Program Files\PostgreSQL\17`)

### 1. Database Creation (Once PostgreSQL Service is Running)
```powershell
$env:PGCLIENTENCODING = "UTF8"
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -c "CREATE DATABASE quickpick ENCODING 'UTF8';"
```

### 2. Configure Environment Files
```powershell
copy apps\api\.env.example apps\api\.env
copy apps\web\.env.example apps\web\.env.local
copy apps\mobile\.env.example apps\mobile\.env
copy apps\merchant-mobile\.env.example apps\merchant-mobile\.env
```
Edit `apps/api/.env` to set your local PostgreSQL `DATABASE_URL`, a strong `JWT_SECRET`, and (optionally) `GEMINI_API_KEY` (`GEMINI_MODEL=gemini-3.5-flash-lite` by default; search falls back deterministically when unavailable). Ensure `CORS_ORIGINS` includes every frontend origin (e.g. `http://localhost:3000,http://127.0.0.1:3000,http://localhost:8081`).

### 3. Install, Build Shared Packages, Migrate & Seed
```powershell
npm.cmd install
npm.cmd run build:packages
npm.cmd --workspace=apps/api run prisma:generate
npm.cmd --workspace=apps/api run prisma:migrate
npm.cmd --workspace=apps/api run prisma:seed
```

### 4. Run Applications
```powershell
# Backend API (http://localhost:4000/api, Swagger: http://localhost:4000/api/docs)
npm.cmd --workspace=apps/api run start:dev

# Web App: Customer (/), Merchant (/merchant), Admin (/admin) at http://localhost:3000
npm.cmd --workspace=apps/web run dev

# Customer Mobile App (Expo)
npm.cmd --workspace=apps/mobile run start

# Merchant Mobile App (Expo)
npm.cmd --workspace=apps/merchant-mobile run start
```
> **Physical-device mobile testing note:** Both mobile apps automatically derive your machine's LAN host IP from Expo `hostUri` when `EXPO_PUBLIC_API_URL` points to `localhost`, or you can set `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:4000/api` directly in `apps/mobile/.env` and `apps/merchant-mobile/.env`.

---

## Testing & Build Commands

```powershell
# Workspace TypeScript check across all 6 workspaces
npm.cmd run typecheck

# Backend Jest unit + live PostgreSQL API integration tests
npm.cmd --workspace=apps/api run test

# Mobile Jest unit tests
npm.cmd --workspace=apps/mobile run test
npm.cmd --workspace=apps/merchant-mobile run test

# Production builds
npm.cmd --workspace=apps/api run build
npm.cmd --workspace=apps/web run build

# Playwright Web QA suites (against running API :4000 & Web :3000)
npx.cmd --prefix apps/web playwright test

# Expo Web production export checks
npx.cmd --prefix apps/mobile expo export --platform web --output-dir dist
npx.cmd --prefix apps/merchant-mobile expo export --platform web --output-dir dist
```

---

## Production Deployment Prerequisites

Before deploying outside local development:
1. Run `npm.cmd --workspace=apps/api run prisma:deploy` against the target PostgreSQL instance.
2. Set `NODE_ENV=production` and a high-entropy `JWT_SECRET` (>= 32 random chars) plus production `DATABASE_URL`, `CORS_ORIGINS`, and optional `GEMINI_API_KEY`.
3. Terminate TLS/HTTPS at a reverse proxy or managed platform ingress.
4. For multi-instance horizontal backend scaling, move the in-memory sliding-window rate limiter (`apps/api/src/common/middleware/rate-limit.middleware.ts`) to shared Redis storage.
5. For Android/iOS native releases, build with EAS Build or native macOS/Linux CI toolchains (Windows hosts with restrictive Smart App Control policies can block unsigned `hermesc.exe` bytecode spawning locally).
