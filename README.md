# QuickPick (`quickpick-platform`)

**AI-assisted local shop discovery and express pickup platform — spanning a Customer Website, a Merchant Web Dashboard, a dedicated Customer Android App, a dedicated Merchant Android App, and a shared NestJS + PostgreSQL backend.**

[![Live Website](https://img.shields.io/badge/Live_Website-Vercel-0F172A?logo=vercel)](https://quickpick-platform.vercel.app)
[![Merchant Web](https://img.shields.io/badge/Merchant_Dashboard-Vercel-2563EB?logo=vercel)](https://quickpick-platform.vercel.app/merchant)
[![Backend Health](https://img.shields.io/badge/Shared_API-Render-1D4ED8?logo=render)](https://quickpick-platform.onrender.com/api/health)
[![Customer APK](https://img.shields.io/badge/Customer_Android-APK_v0.1.0-16A34A?logo=android)](https://expo.dev/artifacts/eas/g3SuCZdwWTvMgDo1n_CAX-INrxWDvrK22C5Eb8_PzAk.apk)
[![Merchant APK](https://img.shields.io/badge/Merchant_Android-APK_v0.1.0-0F172A?logo=android)](https://expo.dev/artifacts/eas/FrWHKcxEsrb9Z-jAwwQ8T2eHO8Me9cPN0YmzuTYUaNI.apk)

---

## Live Demo & Android Downloads

| Client | Package / Route | Version / Build | Link |
| :--- | :--- | :--- | :--- |
| **Customer Website** | `/`, `/customer` | Web (Next.js 16) | [quickpick-platform.vercel.app](https://quickpick-platform.vercel.app) |
| **Merchant Web Dashboard** | `/merchant` | Web (Next.js 16) | [quickpick-platform.vercel.app/merchant](https://quickpick-platform.vercel.app/merchant) |
| **Customer Android APK** | `com.quickpick.customer` | `v0.1.0` (`versionCode: 3`, EAS `d40936e0`) | [Download Customer APK](https://expo.dev/artifacts/eas/g3SuCZdwWTvMgDo1n_CAX-INrxWDvrK22C5Eb8_PzAk.apk) |
| **Merchant Android APK** | `com.quickpick.merchant` | `v0.1.0` (`versionCode: 3`, EAS `2aa293eb`) | [Download Merchant APK](https://expo.dev/artifacts/eas/FrWHKcxEsrb9Z-jAwwQ8T2eHO8Me9cPN0YmzuTYUaNI.apk) |
| **Shared REST API** | NestJS Modular Monolith | Health Endpoint | [quickpick-platform.onrender.com/api/health](https://quickpick-platform.onrender.com/api/health) |

> **Backend Parity:** Both the web portals and the two Android APKs connect to the same production NestJS API (`https://quickpick-platform.onrender.com/api`) and PostgreSQL database, so updates in one client immediately sync across the others. *(Note: Expo EAS `.apk` artifact links expire on `2027-01-06` unless re-hosted on GitHub Releases.)*

---

## Project Overview & Real-World Problem

Neighborhood brick-and-mortar shops (bakeries, pharmacies, groceries, tiffin centers, and cafes) lose local foot traffic when shoppers cannot quickly check whether nearby stores stock specific items without calling or waiting in line—while delivery-first marketplaces impose high commissions and courier fees.

**QuickPick** solves this with a **zero-delivery, pickup-first local commerce ecosystem**:
- **Customers** search naturally (for example, *"Find 2 sourdough loaves within 5 km"* or *"I need bread and eggs from the same shop"*), inspect **real PostgreSQL catalog stock** from approved stores, pre-order for a chosen pickup time, and verify collection at the counter using a **6-digit pickup verification code**.
- **Merchants** control store open/closed status, manage products and custom categories, track incoming orders in real time, advance preparation states, and verify customer pickup OTPs from either the **Merchant Web Dashboard** or the **Merchant Android App**.
- **Platform Admins** review shop onboarding applications, moderate products, govern user accounts, and monitor platform activity through `/admin`.

---

## Implemented Workflows Across Platforms

### 1. Customer Experience (`apps/web` + Customer Android `apps/mobile`)
- **Search-First Discovery & Gemini AI Smart Search (`POST /api/ai/smart-search`):** Parses natural-language queries into validated JSON intent (`productQuery`, `keywords[]`, `requestedItems[]`, `quantity`, `radiusKm`), falls back transparently to deterministic NLP parsing when AI is unavailable, and queries approved PostgreSQL inventory with Haversine radius filtering (`1–10 km` or all city) plus live GPS (`navigator.geolocation` / `expo-location`).
- **Shop Browsing, Cart & Scheduling:** Browse city stores and dynamic product categories, add products with live stock clamping and single-shop cart protection, submit custom free-text requests, choose `Ready By` / `Pickup At` times, and select **Cash at Shop (`CASH_AT_SHOP`)** or simulated **UPI Demo (`UPI_DEMO`)**.
- **Order Tracking & Pickup OTP Pass:** Displays the 6-digit pickup OTP once a merchant accepts the order (`CONFIRMED` through `PICKED_UP`), supports self-service cancellation on `PENDING`/`CONFIRMED` orders, and refreshes live order status (`15s` polling on Android Order Detail + pull-to-refresh on Order History).
- **UI & Role Safety:** Persisted Light and Dark themes, safe-area and keyboard handling, Customer-only login guards, and isolated cart storage (`localStorage` on web; serialized `expo-file-system` + `expo-secure-store` JWT on Android).

### 2. Merchant Operations (`apps/web` `/merchant` + Merchant Android `apps/merchant-mobile`)
- **Merchant Authentication & Approval Gate:** Dedicated Merchant Sign In and Sign Up (`POST /api/auth/register/merchant`), blocking Customer/Admin accounts and keeping store operations locked while `PENDING_APPROVAL`.
- **Store & Catalog Management:** Toggle shop Open/Closed (`PATCH /api/shops/:id/open`), edit storefront details, switch across multiple owned shops, and create/edit products with custom categories, integer-paise pricing, stock counts, and soft availability toggles (`PATCH /api/products/:id`).
- **Order Fulfillment & OTP Verification:** Auto-syncs incoming customer orders (`5s` on Web; `6s` + foreground resume on Android), transitions `PENDING -> CONFIRMED -> PREPARING -> READY_FOR_PICKUP`, enforces mandatory rejection reasons with atomic stock restoration, and verifies 6-digit customer pickup codes (`POST /api/orders/merchant/verify-pickup`) to complete handover (`PICKED_UP`).

### 3. Admin Governance Console (`apps/web` `/admin`)
- Protected by `ADMIN` JWT role guards (`JwtAuthGuard` + `@Roles(UserRole.ADMIN)`), surfacing live PostgreSQL aggregations, shop approvals/suspensions, product moderation, user status controls, support ticket triage, and activity audit logs.

---

## Verified Technology Stack

| Layer | Verified Stack | Notes |
| :--- | :--- | :--- |
| **Web Platform** | Next.js `16` (`^16.5.3`), React `19.3.1`, TypeScript `^5.8.2`, Tailwind CSS `^3.4.17` | Hosted on Vercel; supports independent Customer, Merchant, and Admin portal sessions |
| **Customer Android** | React Native `0.88.2`, Expo SDK `58` (`~58.1.4`), Expo Router `~58.1.1`, `expo-location`, `expo-secure-store`, `expo-file-system` | Standalone Android app (`com.quickpick.customer`), built via Expo EAS |
| **Merchant Android** | React Native `0.88.2`, Expo SDK `58` (`~58.1.4`), Expo Router `~58.1.1`, `expo-secure-store` | Standalone Android app (`com.quickpick.merchant`), built via Expo EAS |
| **Backend API** | NestJS `11` (`^11.0.12`), TypeScript, `class-validator`, `bcryptjs`, Swagger OpenAPI | Modular Monolith hosted on Render |
| **Database & ORM** | PostgreSQL (`17.x` local / Neon Managed Postgres in production) + Prisma `6.6.0` | Atomic `$transaction` inventory/order updates and `onDelete: Restrict` historical receipt integrity |
| **AI Search** | Google Gemini API (`@google/genai` `^3.8.0`, default `gemini-3.5-flash-lite`) | Strictly backend-only intent parsing with deterministic fallback |
| **Shared Packages** | `@quickpick/shared-types`, `@quickpick/validation`, `@quickpick/config` | Shared DTO contracts, phone/time validators, and order transition state machine |
| **Testing** | Jest `30.5.2`, Playwright `1.65.2` | Backend API unit/E2E tests, Mobile unit suites, and Web E2E suites |

---

## Architecture Overview

```text
  [Customer Website]       ──HTTPS──┐
  [Merchant / Admin Web]   ──HTTPS──┼──▶ NestJS Modular Monolith (apps/api)
  [Customer Android APK]   ──HTTPS──┤       ├── AuthModule · ShopsModule · CatalogModule
  [Merchant Android APK]   ──HTTPS──┘       ├── OrdersModule · NotificationsModule · SupportModule
                                            ├── AdminModule · HealthModule
                                            ├── PrismaService ──▶ PostgreSQL (Neon / local)
                                            └── AiModule      ──▶ Gemini API (intent JSON) + Fallback
```

- **Grounded AI Execution:** Gemini never generates SQL and never invents products, prices, or stock. `GeminiIntentService` produces validated intent JSON, and `AiService` queries PostgreSQL strictly for `APPROVED` shops and products.
- **Race-Safe Fulfillment:** Order placement, stock decrement, cancellation stock restoration, and counter pickup verification execute inside atomic Prisma transactions with compare-and-swap status checks.

---

## Screenshots

- Fresh UI screenshots reflecting the current navy-and-blue production interface are not yet committed to `docs/screenshots/`.
- Screens queued for fresh capture: Customer Landing & AI Search, Customer Checkout & OTP Pass, Merchant Web Overview & Pickup Verification, Customer Android Home/Order Pass, and Merchant Android Queue/Verify tabs.

---

## Demo & Evaluation Access

- **Customer Demo Entry Point (Live Web & Customer APK):** Open [quickpick-platform.vercel.app](https://quickpick-platform.vercel.app) or install the Customer Android APK and choose **Sign In → Register** to create a Customer account and run end-to-end pickup pre-orders against live approved stores.
- **Merchant Demo Access:** Production demo merchant store passwords are kept offline and not published in Git so live catalog and order state cannot be modified anonymously. Evaluators can submit a new store via **Merchant Sign Up** (`PENDING_APPROVAL` onboarding state) or run the full local seed environment below for hands-on merchant fulfillment testing.
- **Administrator Access:** **Administrator access is restricted, and admin credentials are not publicly provided.** Production admin accounts are provisioned exclusively via offline CLI ([apps/api/prisma/bootstrap-admin.ts](apps/api/prisma/bootstrap-admin.ts)).

---

## Monorepo Structure

```text
QuickPick/
├── apps/
│   ├── api/                 # NestJS Modular Monolith + Prisma + Gemini AI
│   ├── web/                 # Next.js 16 web portals (Customer, Merchant, Admin)
│   ├── mobile/              # Expo Customer Android app (com.quickpick.customer)
│   └── merchant-mobile/     # Expo Merchant Android app (com.quickpick.merchant)
├── packages/
│   ├── shared-types/        # Shared TypeScript DTOs, enums, and API contracts
│   ├── validation/          # Shared order transition matrix and input validators
│   └── config/              # Shared TypeScript configs
├── docs/                    # Architecture, local run guide, deployment & checklist docs
├── scripts/                 # Independent Next.js portal dev launcher (dev-portal.mjs)
└── package.json
```

---

## Local Development Setup

### Prerequisites
- **Node.js `>= 20.0.0`** and **npm `>= 10.0.0`** *(in Windows PowerShell, use `npm.cmd` and `npx.cmd`)*
- **PostgreSQL `17.x`** running locally

### 1. Create the Database & Copy `.env.example` Templates
```powershell
$env:PGCLIENTENCODING = "UTF8"
psql -U postgres -c "CREATE DATABASE quickpick ENCODING 'UTF8';"

copy apps\api\.env.example apps\api\.env
copy apps\web\.env.example apps\web\.env.local
copy apps\mobile\.env.example apps\mobile\.env
copy apps\merchant-mobile\.env.example apps\merchant-mobile\.env
```

### 2. Configure Environment Variables (Placeholders Only)

**`apps/api/.env`**
```env
PORT=4000
NODE_ENV=development
CORS_ORIGINS=http://localhost:3000,http://localhost:3001,http://localhost:3002,http://127.0.0.1:3000,http://127.0.0.1:3001,http://127.0.0.1:3002,http://localhost:8081
TRUST_PROXY=0
ENABLE_SWAGGER=true
DATABASE_URL="postgresql://postgres:<YOUR_POSTGRES_PASSWORD>@localhost:5432/quickpick?schema=public"
JWT_SECRET="<REPLACE_WITH_AT_LEAST_32_CHAR_RANDOM_SECRET>"
JWT_EXPIRES_IN="24h"
GEMINI_API_KEY="<OPTIONAL_BACKEND_ONLY_GEMINI_KEY>"
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TIMEOUT_MS="8000"
RATE_LIMIT_MAX="60"
RATE_LIMIT_AUTH_MAX="30"
RATE_LIMIT_WINDOW_MS="60000"
```

**`apps/web/.env.local`**
```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
```

**`apps/mobile/.env` & `apps/merchant-mobile/.env`**
```env
EXPO_PUBLIC_API_URL=http://localhost:4000/api
```

### 3. Install Dependencies, Migrate & Seed Local Data
```powershell
npm.cmd install
npm.cmd run build:packages
npm.cmd --workspace=apps/api run prisma:generate
npm.cmd --workspace=apps/api run prisma:migrate
npm.cmd --workspace=apps/api run prisma:seed
```

### 4. Start Services & Run Verification
```powershell
# Backend API (:4000) & independent Web portals (:3000 Customer, :3001 Merchant, :3002 Admin)
npm.cmd run dev:api
npm.cmd run dev:web
npm.cmd run dev:merchant
npm.cmd run dev:admin

# Mobile Metro bundlers (Customer :8081, Merchant :8082)
npm.cmd run dev:mobile
npx.cmd --prefix apps/merchant-mobile expo start --port 8082

# Typecheck & test suites
npm.cmd run typecheck
npm.cmd --workspace=apps/api run test
npm.cmd --workspace=apps/mobile run test
npm.cmd --workspace=apps/merchant-mobile run test
```

---

## Security Notes

- **Secrets Isolation:** `DATABASE_URL`, `JWT_SECRET`, and `GEMINI_API_KEY` reside exclusively in the backend environment and are never exposed to web or mobile bundles; `.gitignore` blocks all `.env`, `.env.*` (except `.env.example`), keystores, and `.quickpick-*-credentials.local.json` files.
- **Production Fail-Fast Guards:** Outside explicit `development`/`test`, the NestJS API refuses startup if `JWT_SECRET` is weak or default, enforces explicit `https://` `CORS_ORIGINS`, disables Swagger by default (`ENABLE_SWAGGER`), and blocks `prisma:seed` execution.
- **Android Binary Hardening:** Release configurations enforce HTTPS `EXPO_PUBLIC_API_URL`, disable `android:allowBackup` and cleartext HTTP traffic (`plugins/withAndroidSecurityHardening.js`), and store tokens exclusively in `expo-secure-store`.
- **OTP Privacy & Soft-Disable Products:** Merchant and Admin views mask `pickupCode` as `••••••` until counter verification (`PICKED_UP`), while products use `isAvailable` soft-disabling instead of hard deletion (`onDelete: Restrict`) to preserve historical orders and receipts.
- **Scaling Note:** Sliding-window rate limiting runs in memory for single-instance deployment; migrate to Redis before scaling `apps/api` horizontally.

---

## Documentation

- [Project Architecture](docs/architecture.md)
- [Local Development Guide](docs/local-development-guide.md)
- [Production Deployment Guide](docs/production-deployment.md)
- [Production Environment Variables](docs/production-environment-variables.md)
- [Production Launch Checklist](docs/production-checklist.md)
- [Portfolio Demo & Interview Guide](docs/portfolio-demo-guide.md)
- [MVP Development Roadmap](docs/roadmap-mvp.md)

---

## License

For portfolio review and evaluation. Replace with an OSI license file (such as MIT) before accepting external open-source contributions.
