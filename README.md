# QuickPick

**AI-assisted neighborhood shop discovery and express pickup commerce platform — uniting a Next.js Web Platform, a dedicated Customer Android App, a dedicated Merchant Android App, and a shared NestJS + PostgreSQL backend.**

[![Live Web](https://img.shields.io/badge/Customer_Web-Vercel_Live-0F172A?logo=vercel)](https://quickpick-platform.vercel.app)
[![Merchant Portal](https://img.shields.io/badge/Merchant_Portal-Vercel_Live-2563EB?logo=vercel)](https://quickpick-platform.vercel.app/merchant)
[![Shared API](https://img.shields.io/badge/Shared_API-Render_Health_OK-1D4ED8?logo=render)](https://quickpick-platform.onrender.com/api/health)
[![Customer APK](https://img.shields.io/badge/Customer_Android-v0.1.0_APK-16A34A?logo=android)](https://expo.dev/artifacts/eas/g3SuCZdwWTvMgDo1n_CAX-INrxWDvrK22C5Eb8_PzAk.apk)
[![Merchant APK](https://img.shields.io/badge/Merchant_Android-v0.1.0_APK-0F172A?logo=android)](https://expo.dev/artifacts/eas/FrWHKcxEsrb9Z-jAwwQ8T2eHO8Me9cPN0YmzuTYUaNI.apk)

QuickPick eliminates uncertain storefront visits and delivery commissions by letting shoppers search live nearby inventory using natural language, reserve items for scheduled store collection, and verify handoff at the counter with a role-isolated 6-digit pickup OTP.

---

## Demo Access & Evaluation

> **Sandbox Activation Notice:** Dedicated sandbox backend guardrails and seeding tooling have been implemented on the development branch and are awaiting production deployment and provisioning approval. **Live sandbox credentials are withheld until the updated backend is deployed and provisioned** so public visitors cannot mutate flagship stores or expose evaluator data.

### Evaluator Credentials (Sandbox Target)

| Role | Target Storefront | Login Email | Password Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Customer Demo** | All Approved Shops (`QuickPick Sandbox Store` in Vizianagaram) | `demo.customer@quickpick.local` *(or self-register via **Register**)* | `<PENDING_SANDBOX_PROVISIONING>` | Self-registration on live Customer Web/Android works immediately with any test email |
| **Merchant Demo** | `QuickPick Sandbox Store` (`shop-quickpick-sandbox`) | `demo.merchant@quickpick.local` | `<PENDING_SANDBOX_PROVISIONING>` | Works identically on Merchant Web (`/merchant`) and Merchant Android APK |
| **Administrator** | Platform Governance Console (`/admin`) | *Restricted* | *Not publicly provided* | Admin accounts require offline CLI provisioning (`prisma:bootstrap-admin`) and `ADMIN` RBAC |

### End-to-End Customer-to-Merchant Walkthrough

Once sandbox credentials are active (or when running locally with `prisma:init-sandbox` / `prisma:seed`), evaluators can verify cross-client synchronization across Web and Android in under two minutes:

1. **Place Order (Customer Web or Customer Android APK):** Sign in as a Customer, open **QuickPick Sandbox Store** (`Vizianagaram`), add stocked items to the cart, select a pickup window and `Cash at Shop` (or `UPI Demo`), and submit the pre-order.
2. **Receive & Accept (Merchant Web `/merchant` or Merchant Android APK):** Sign in with the Merchant Sandbox account; incoming `PENDING` orders auto-sync every `5s` (Web) or `6s` (Android). Click **Accept Order** (`CONFIRMED`) — the backend generates a 6-digit `pickupCode` visible only to the Customer while masked as `••••••` to the Merchant.
3. **Prepare & Mark Ready:** Transition the order to **Preparing** (`PREPARING`) and then **Mark Ready for Pickup** (`READY_FOR_PICKUP`).
4. **Counter OTP Verification:** Read the 6-digit pickup OTP from Customer **My Orders / Order Detail**, enter it in the Merchant **Pickup Verification** screen (`POST /api/orders/merchant/verify-pickup`), and observe both clients transition to **Picked Up** (`PICKED_UP`).

### Sandbox Security & Privacy Guardrails

- **Cross-Merchant Isolation:** JWT and ownership checks restrict the sandbox merchant strictly to `shop-quickpick-sandbox`; other stores, products, and orders return HTTP `403`.
- **Evaluator PII Redaction:** Merchant order endpoints strip customer `email` and `phone` and generalize names (`Evaluator #<suffix>`) on sandbox storefronts so evaluators never see another visitor's contact information.
- **Storefront Tamper Protection:** Sandbox guardrails keep `shop-quickpick-sandbox` open, protect core pre-seeded catalog SKUs, and lock shared profile edits while preserving product creation and complete order/OTP fulfillment.

---

## Platform Access & Application Details

All web portals and both Android applications connect to the **single shared NestJS REST API** and PostgreSQL database so state updates propagate across every client in real time.

| Platform | Application | Package / Route | Version / Build | Technology | Purpose / Demo Details | Access Link |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Web** | **Customer Website** | `/`, `/customer`, `/customer/shops/[id]`, `/customer/orders` | Next.js Web (`v0.1.0`) | Next.js 16, React 19, Tailwind CSS | Search-first AI storefront discovery, `1–10 km` radius filtering, shopping list, cart, pickup scheduling, and live 6-digit OTP pass | [Open Customer Web](https://quickpick-platform.vercel.app) |
| **Web** | **Merchant Web Dashboard** | `/merchant`, `/merchant/profile` | Next.js Web (`v0.1.0`) | Next.js 16, React 19, Tailwind CSS | Browser fulfillment portal with `5s` order auto-refresh, product/category CRUD, store open/closed control, and inline counter OTP verification | [Open Merchant Web](https://quickpick-platform.vercel.app/merchant) |
| **Web** | **Admin Portal** | `/admin` | Next.js Web (`v0.1.0`) | Next.js 16, React 19, Tailwind CSS | Restricted platform governance console for shop approvals/suspensions, catalog moderation, user management, support tickets, and audit logs | [Open Admin Console](https://quickpick-platform.vercel.app/admin) |
| **Android** | **Customer Android Application** | `com.quickpick.customer` | `v0.1.0` (`versionCode: 3`, EAS `d40936e0`) | React Native 0.88, Expo SDK 58, Expo Router | Standalone shopper app featuring `expo-location` GPS discovery, persistent per-account cart, order tracking (`15s` detail polling), and pickup OTP display | [Download Customer APK](https://expo.dev/artifacts/eas/g3SuCZdwWTvMgDo1n_CAX-INrxWDvrK22C5Eb8_PzAk.apk) |
| **Android** | **Merchant Android Application** | `com.quickpick.merchant` | `v0.1.0` (`versionCode: 3`, EAS `2aa293eb`) | React Native 0.88, Expo SDK 58, Expo Router | Standalone partner operations app with `6s` queue sync, multi-shop switching, product/stock modal CRUD, order status actions, and dedicated Verify OTP tab | [Download Merchant APK](https://expo.dev/artifacts/eas/FrWHKcxEsrb9Z-jAwwQ8T2eHO8Me9cPN0YmzuTYUaNI.apk) |
| **Backend** | **Shared Backend REST API** | `/api/*` | NestJS 11 (`v0.1.0`) | NestJS 11, Prisma 6, PostgreSQL (Neon), `@google/genai` | Single shared backend serving Customer Web, Merchant Web, Admin Web, Customer Android, and Merchant Android with RBAC, atomic transactions, and Gemini intent parsing | [Check API Health](https://quickpick-platform.onrender.com/api/health) |

> **APK Hosting Note:** Both current Android `.apk` links point to Expo EAS internal `preview` build artifacts (`expo.dev/artifacts/eas/...`) that expire on **`2027-01-06`**. Permanent asset hosting via GitHub Releases (`v0.1.0-android-3`) will replace temporary EAS links once release publication is approved.

---

## Project Overview & Real-World Problem

Local brick-and-mortar merchants—bakeries, pharmacies, groceries, tiffin centers, and specialty shops—often lack real-time online stock visibility, forcing nearby customers to visit blindly or call ahead, while hyperlocal courier platforms charge high per-order commissions.

QuickPick provides a **zero-delivery, pickup-first commerce layer**:
- Shoppers confirm real stock availability and transparent counter pricing before leaving home.
- Orders reserve stock atomically for a selected pickup window (`Pay at Shop` or simulated `UPI Demo`).
- Merchants confirm readiness asynchronously and complete handoff in seconds with a verifiable 6-digit pickup OTP.

---

## Key Features

- **Grounded Gemini Smart Search:** Backend-only `@google/genai` intent extraction paired with deterministic NLP fallback, `1–10 km` Haversine radius filtering, and multi-item same-shop matching over live PostgreSQL inventory.
- **Role-Isolated Multi-Client Ecosystem:** Five purpose-built client interfaces (3 Web portals + 2 standalone Android apps) synchronized against a single NestJS Modular Monolith API and shared `@quickpick/shared-types` + `@quickpick/validation` packages.
- **Atomic Inventory & Order State Machine:** Prisma `$transaction` compare-and-swap transitions enforce valid order lifecycles (`PENDING -> CONFIRMED -> PREPARING -> READY_FOR_PICKUP -> PICKED_UP`), prevent overselling, and restore stock automatically on cancellation or rejection.
- **Counter OTP Privacy & Cooldown Protection:** Plaintext `pickupCode` values remain hidden from Merchant/Admin APIs (`••••••`) until counter verification completes (`PICKED_UP`), guarded by failed-attempt cooldown locks and sliding-window rate limiting.
- **Theme Consistency:** Persisted Light and Dark themes across Web and both Android apps.

---

## Customer Experience

Available across **Customer Website** (`apps/web`) and **Customer Android** (`apps/mobile`):

- **Search-First Discovery:** Natural-language search bar (`"Find 2 sourdough loaves within 5 km"`), live catalog autocomplete (`/api/products/suggestions`), city selection, and live GPS (`navigator.geolocation` / `expo-location`).
- **Shopping List & Single-Shop Cart:** Add catalog products with live stock clamping or custom free-text requests; persisted in browser `localStorage` on Web and account-isolated serialized `expo-file-system` storage on Android.
- **Flexible Checkout & Order Tracking:** Choose `Ready By` or `Pickup At` times, `CASH_AT_SHOP` or explicitly labeled simulated `UPI_DEMO`, self-cancel eligible `PENDING`/`CONFIRMED` orders, and view live status & 6-digit pickup OTPs (`15s` polling on Android Order Detail).

---

## Merchant Operations

Available across **Merchant Web Dashboard** (`apps/web` `/merchant`) and **Merchant Android** (`apps/merchant-mobile`):

- **Partner Onboarding & Approval Gate:** Supports Merchant Sign In and Sign Up (`POST /api/auth/register/merchant`); new storefronts stay in `PENDING_APPROVAL` until verified by a platform Admin.
- **Storefront & Catalog Controls:** Toggle store Open/Closed (`PATCH /api/shops/:id/open`), switch across multiple owned shops, and create or update products with custom category names, integer-paise pricing, stock counts, and soft availability toggles (`PATCH /api/products/:id`).
- **Live Queue Fulfillment & Counter Verification:** Automatically syncs orders (`5s` on Web; `6s` + foreground resume on Android), requires rejection reasons, and completes handover via `POST /api/orders/merchant/verify-pickup`.

---

## Admin Governance

Available at `/admin` (`apps/web`) strictly for authenticated `ADMIN` users:

- **PostgreSQL Platform Metrics & Analytics:** Real-time overview totals and 7-day fulfillment metrics (`/api/admin/overview`, `/api/admin/analytics`).
- **Shop & Catalog Governance:** Approve, reject, or suspend merchant storefronts and moderate catalog items.
- **User & Support Operations:** Inspect accounts, suspend/reactivate customer or merchant access, review order/payment audit views, resolve support tickets, and inspect activity logs.

---

## Verified Technology Stack

| Category | Technologies & Verified Package Versions |
| :--- | :--- |
| **Web Frontend** | Next.js `^16.5.3`, React `19.3.1`, TypeScript `^5.8.2`, Tailwind CSS `^3.4.17` |
| **Android Mobile** | React Native `0.88.2`, Expo SDK `58` (`~58.1.4`), Expo Router `~58.1.1`, `expo-secure-store`, `expo-location`, `expo-file-system` |
| **Backend API** | NestJS `^11.0.12` (Modular Monolith), `class-validator`, `bcryptjs`, `@nestjs/jwt`, Swagger OpenAPI |
| **Database & ORM** | PostgreSQL (`17.x` local / Managed Neon PostgreSQL in production), Prisma ORM `^6.6.0` |
| **AI Integration** | Google Gemini API (`@google/genai` `^3.8.0`, default `gemini-3.5-flash-lite`, backend-only) |
| **Shared Packages** | `@quickpick/shared-types`, `@quickpick/validation`, `@quickpick/config` |
| **QA & Builds** | Jest `^30.5.2`, Playwright `^1.65.2`, Expo EAS Build, Vercel, Render |

---

## System Architecture

```text
  Customer Website (Vercel)        ──HTTPS──┐
  Merchant & Admin Web (Vercel)    ──HTTPS──┼──▶ NestJS Modular Monolith (apps/api @ Render)
  Customer Android APK (Expo)      ──HTTPS──┤      ├── Auth · Shops · Catalog · Orders
  Merchant Android APK (Expo)      ──HTTPS──┘      ├── Notifications · Support · Admin · Health
                                                   ├── Prisma ORM ──▶ PostgreSQL (Neon / Local)
                                                   └── AiModule   ──▶ Google Gemini API + Fallback
```

- **Backend-Only AI Pattern:** Gemini never executes SQL and never returns invented inventory or prices. `GeminiIntentService` outputs schema-validated intent JSON (`SmartSearchIntent`), and `AiService` queries approved PostgreSQL shops/products directly.
- **Single-Origin & Split-Origin Support:** `apps/web` isolates Customer, Merchant, and Admin JWTs under dedicated `localStorage` keys so all three portals can run independently in the same browser session without overwriting each other.

---

## API Overview

Global route prefix: `/api` (Swagger documentation served at `/api/docs` in development only; disabled outside dev/test unless `ENABLE_SWAGGER=true`).

| Module | Base Routes | Responsibility |
| :--- | :--- | :--- |
| **Auth** | `/api/auth/register/*`, `/api/auth/login`, `/api/auth/me` | JWT authentication, password hashing (`bcryptjs`), profile updates, dev-only Demo OTP |
| **Shops & Cities** | `/api/cities`, `/api/shops`, `/api/shops/merchant/my`, `/api/shops/:id/open` | Geolocation + Haversine shop discovery, merchant shop management |
| **Catalog** | `/api/products/categories`, `/api/products/suggestions`, `/api/shops/:id/products` | Product discovery, autocomplete suggestions, merchant inventory CRUD |
| **Orders** | `/api/orders`, `/api/orders/my`, `/api/orders/merchant`, `/api/orders/merchant/verify-pickup` | Transactional pre-order creation, UPI demo simulation, fulfillment transitions, OTP verification |
| **AI Search** | `/api/ai/smart-search` | Gemini intent parsing + deterministic fallback + PostgreSQL catalog ranking |
| **Admin** | `/api/admin/*` | `ADMIN`-only RBAC endpoints for metrics, shop approvals, moderation, users, tickets, logs |
| **Notifications & Support** | `/api/notifications`, `/api/support/tickets` | User notifications and support ticket creation/history |
| **Health** | `/api/health` | Database connectivity readiness probe (returns HTTP `503` when DB unreachable) |

---

## Screenshots

- Fresh UI screenshots reflecting the current navy-and-blue production design across Web and Android are pending capture and publication into `docs/screenshots/`.
- Planned capture set: Customer Landing & AI Search, Customer Checkout & 6-digit OTP Pass, Merchant Web Overview & Pickup Verification, Customer Android Home/Order Pass, and Merchant Android Queue/Verify tabs.

---

## Repository Structure

```text
QuickPick/
├── apps/
│   ├── api/                 # NestJS Modular Monolith API, Prisma schema/migrations, seed & sandbox scripts
│   ├── web/                 # Next.js 16 application (Customer, Merchant, and Admin portals)
│   ├── mobile/              # Expo SDK 58 Customer Android app (com.quickpick.customer)
│   └── merchant-mobile/     # Expo SDK 58 Merchant Android app (com.quickpick.merchant)
├── packages/
│   ├── shared-types/        # Shared DTO interfaces, enums (UserRole, OrderStatus, ShopStatus)
│   ├── validation/          # Shared order transition matrix, Kolkata schedule & phone validators
│   └── config/              # Shared TypeScript configuration presets
├── docs/                    # Architecture, deployment, env reference, checklists, local run guide
├── scripts/                 # Multi-portal Next.js dev runner (dev-portal.mjs)
└── package.json             # npm workspaces root configuration
```

---

## Local Development Setup

### Prerequisites
- **Node.js `>= 20.0.0`** and **npm `>= 10.0.0`** *(in Windows PowerShell, invoke `npm.cmd` and `npx.cmd`)*
- **PostgreSQL `17.x`** running locally on `localhost:5432`

### 1. Create Database & Copy Templates
```powershell
$env:PGCLIENTENCODING = "UTF8"
psql -U postgres -c "CREATE DATABASE quickpick ENCODING 'UTF8';"

copy apps\api\.env.example apps\api\.env
copy apps\web\.env.example apps\web\.env.local
copy apps\mobile\.env.example apps\mobile\.env
copy apps\merchant-mobile\.env.example apps\merchant-mobile\.env
```

### 2. Install Dependencies, Migrate & Seed
```powershell
npm.cmd install
npm.cmd run build:packages
npm.cmd --workspace=apps/api run prisma:generate
npm.cmd --workspace=apps/api run prisma:migrate
npm.cmd --workspace=apps/api run prisma:seed
```

To also provision the isolated sandbox demo accounts and `QuickPick Sandbox Store` locally (never passing secrets via CLI flags):
```powershell
$env:SANDBOX_CUSTOMER_PASSWORD = "<CHOOSE_SANDBOX_CUSTOMER_PASSWORD>"
$env:SANDBOX_MERCHANT_PASSWORD = "<CHOOSE_SANDBOX_MERCHANT_PASSWORD>"
npm.cmd --workspace=apps/api run prisma:init-sandbox
```

### 3. Run Local Services
```powershell
# Backend API (:4000) & independent Web portals (:3000 Customer, :3001 Merchant, :3002 Admin)
npm.cmd run dev:api
npm.cmd run dev:web
npm.cmd run dev:merchant
npm.cmd run dev:admin

# Mobile Metro bundlers (Customer :8081, Merchant :8082)
npm.cmd run dev:mobile
npx.cmd --prefix apps/merchant-mobile expo start --port 8082
```

---

## Environment Variables

All real secrets reside strictly outside Git (`.env*` ignored by `.gitignore`; `.env.example` templates committed only with placeholders).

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
DEMO_SANDBOX_MERCHANT_EMAILS="demo.merchant@quickpick.local"
DEMO_SANDBOX_CUSTOMER_EMAILS="demo.customer@quickpick.local"
```

**`apps/web/.env.local`**
```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
```

**`apps/mobile/.env` & `apps/merchant-mobile/.env`**
```env
EXPO_PUBLIC_API_URL=http://localhost:4000/api
```

---

## Security Architecture & Notes

- **Fail-Fast Production Guards:** Outside explicit `development`/`test`, the API rejects startup if `JWT_SECRET` is weak, default, or `< 32` chars, enforces HTTPS-only non-localhost `CORS_ORIGINS`, bounds `TRUST_PROXY` (`0–3`), disables Swagger unless explicitly opted in, and blocks `prisma:seed`.
- **RBAC & Ownership Verification:** Every authenticated request re-verifies account `role` and `isActive` from PostgreSQL inside `JwtAuthGuard`; merchant endpoints derive `ownerId` strictly from the verified JWT.
- **Android Release Hardening:** Production/preview profiles enforce HTTPS `EXPO_PUBLIC_API_URL`, store JWTs solely in `expo-secure-store`, and set `android:allowBackup="false"` and `cleartextTrafficPermitted="false"` via config plugin.
- **Soft-Disable Product Integrity:** Products use `isAvailable` toggling instead of hard deletion (`OrderItem` enforces `onDelete: Restrict`) so historical orders and receipts remain intact.
- **Single-Instance Rate Limiting:** Sliding-window rate limiting and OTP cooldown maps run in process memory; migrate to Redis prior to multi-replica backend scaling.

---

## Testing & Verification

```powershell
npm.cmd run typecheck                                   # TypeScript across all 6 workspaces
npm.cmd --workspace=apps/api run test                   # Backend NestJS unit + E2E specs
npm.cmd --workspace=apps/mobile run test                # Customer Mobile Jest unit suite
npm.cmd --workspace=apps/merchant-mobile run test       # Merchant Mobile Jest unit suite
npx.cmd --prefix apps/web playwright test               # Web Playwright E2E suites
```

- **Automated Verification Scope:** Covers monorepo TypeScript checks (`6/6` workspaces), API Jest unit specs (including sandbox guardrails and seeding validation), mocked-native Mobile Jest suites (`22/22` Customer Mobile, `14/14` Merchant Mobile), and Playwright browser specs.
- **Physical Device Testing Note:** Compiled `.apk` installers are built via Expo EAS cloud runners (`eas.json` `preview` profile); physical Android phone and Play Protect runtime verification must be executed on target Android hardware before any Play Store `.aab` submission.

---

## Deployment Information

- **Web Platform (`apps/web`):** Deployed on **Vercel** (`https://quickpick-platform.vercel.app`) with build-time `NEXT_PUBLIC_API_URL`.
- **Backend API (`apps/api`):** Deployed on **Render** (`https://quickpick-platform.onrender.com/api`) connected to managed **Neon PostgreSQL**.
- **Mobile Builds (`apps/mobile` & `apps/merchant-mobile`):** Built via **Expo EAS Build** (`preview` `.apk` and `production` `.aab` profiles). Production Admin provisioning runs offline via `prisma:bootstrap-admin`, and isolated evaluator demo seeding runs offline via `prisma:init-sandbox`.

---

## Documentation References

- [Project Architecture](docs/architecture.md)
- [Local Development Guide](docs/local-development-guide.md)
- [Production Deployment Guide](docs/production-deployment.md)
- [Production Environment Variables](docs/production-environment-variables.md)
- [Production Launch Checklist](docs/production-checklist.md)
- [Portfolio Demo & Interview Guide](docs/portfolio-demo-guide.md)
- [MVP Development Roadmap](docs/roadmap-mvp.md)

---

## License

For portfolio review and evaluation. Replace with an OSI-approved license file (such as MIT) prior to accepting external open-source contributions.
