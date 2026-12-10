# Quick Pick (`quickpick-platform`)

**QuickPick — AI-assisted local shop discovery and pre-order pickup platform**

### Overview & Real-World Problem
Neighborhood brick-and-mortar shops (bakeries, grocers, cafes, pharmacies, and specialty stores) lose local foot traffic when shoppers cannot quickly check which nearby stores actually stock specific items or avoid waiting at the counter—while hyperlocal delivery apps charge steep commissions and courier markups.

**Quick Pick** solves this with a zero-delivery, **pickup-first local commerce platform**:
- Shoppers search naturally (for example, *"Find 2 sourdough loaves within 5 km"* or *"I need bread and eggs from the same shop"*), see **live PostgreSQL inventory** from approved nearby stores, reserve items for a chosen pickup slot (**Pay at Pickup**), and verify collection at the counter using a **6-digit pickup code**.
- Merchants operate a full real-time fulfillment dashboard across Web and Mobile without sharing customers' pickup codes until counter handoff.
- Admins verify shops, moderate catalogs, govern accounts, and monitor platform-wide pickup reservations.

> **Current Project Stage:** Feature-complete **QP-17 Portfolio Freeze** across NestJS API, PostgreSQL + Prisma, Next.js Web (Customer, Merchant, Admin), Customer Expo App, and Merchant Expo App.

---

## AI Smart Search Architecture (`POST /api/ai/smart-search`)

1. **Backend-Only Structured Intent (`@google/genai`)**: `GeminiIntentService` keeps `GEMINI_API_KEY` strictly on the NestJS server (`GEMINI_MODEL=gemini-3.5-flash-lite` by default) and coerces natural-language prompts into validated JSON: `productQuery`, `keywords[]`, `requestedItems[]`, `quantity`, `unit`, `radiusKm` (`1–10 km`, defaulting `"near me"` / `"nearby"` queries to `5 km`), `locationPreference`, and `pickupSlotId`.
2. **Reliable Deterministic Fallback**: If `GEMINI_API_KEY` is unset, timed out, rate-limited, or returns malformed output, `AiService` seamlessly invokes deterministic rule extraction (`deterministic-intent.util.ts`) and notifies the UI honestly.
3. **Grounded PostgreSQL Execution**: AI never writes SQL and never fabricates prices or inventory. `AiService` queries PostgreSQL for `APPROVED` shops and `APPROVED` products, applies Haversine distance filtering (`radiusKm`), and on multi-item requests (`"bread and eggs from the same shop"`) excludes partial stores missing any requested item.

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
- [Portfolio Demo & Interview Guide](docs/portfolio-demo-guide.md)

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

### 4. Environment Variable Reference (`.env.example` Templates)

| Workspace | Variable | Purpose |
| --- | --- | --- |
| `apps/api` | `PORT`, `NODE_ENV`, `CORS_ORIGINS` | API HTTP port (`4000`), environment mode, and allowed browser origins |
| `apps/api` | `TRUST_PROXY`, `ENABLE_SWAGGER` | Reverse-proxy hop count (`0` local) and Swagger UI opt-in |
| `apps/api` | `DATABASE_URL` | PostgreSQL connection string (`quickpick` database) |
| `apps/api` | `JWT_SECRET`, `JWT_EXPIRES_IN` | HS256 signing secret (>= 16 chars enforced outside dev/test) and TTL |
| `apps/api` | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS` | Backend-only Gemini API key, model (`gemini-3.5-flash-lite`), and timeout |
| `apps/api` | `RATE_LIMIT_MAX`, `RATE_LIMIT_AUTH_MAX`, `RATE_LIMIT_WINDOW_MS` | Sliding-window limits for AI/API and auth/pickup endpoints |
| `apps/web` | `NEXT_PUBLIC_API_URL` | Public NestJS API base URL (`http://localhost:4000/api`) |
| `apps/mobile` | `EXPO_PUBLIC_API_URL` | API base URL (`localhost` auto-resolves to LAN host IP in Expo Go) |
| `apps/merchant-mobile` | `EXPO_PUBLIC_API_URL` | API base URL (`localhost` auto-resolves to LAN host IP in Expo Go) |

### 5. Run Applications
```powershell
# Backend API (http://localhost:4000/api, Swagger: http://localhost:4000/api/docs)
npm.cmd --workspace=apps/api run start:dev

# Web App: Customer (/), Merchant (/merchant), Admin (/admin) at http://localhost:3000
npm.cmd --workspace=apps/web run dev

# Customer Mobile App (Expo on port 8081)
npm.cmd --workspace=apps/mobile run start

# Merchant Mobile App (Expo on port 8082 if running concurrently)
npx.cmd --prefix apps/merchant-mobile expo start --port 8082
```

### 6. Physical Android Phone Testing via Expo Go
1. Ensure your development PC and Android phone are on the **same Wi-Fi network** (Private network profile in Windows so ports `4000`, `8081`, and `8082` are reachable on LAN).
2. Confirm `apps/api` is running (`npm.cmd --workspace=apps/api run start:dev` binds dual-stack across all local interfaces on port `4000`).
3. Leave `EXPO_PUBLIC_API_URL=http://localhost:4000/api` in `apps/mobile/.env` and `apps/merchant-mobile/.env` (or set your machine's LAN IPv4 address explicitly). When opened via **Expo Go**, `resolveApiBaseUrl()` extracts your computer's LAN host IP from Expo `hostUri` automatically.
4. Start Customer Mobile (`cd apps/mobile && npx.cmd expo start --lan`) and Merchant Mobile (`cd apps/merchant-mobile && npx.cmd expo start --lan --port 8082`), then scan each QR code using **Expo Go** on Android.
5. Sign in with seeded credentials from `apps/api/prisma/seed.ts` (or register a new Customer in-app) to test location permissions, radius filtering, checkout, pickup verification, and inventory management end-to-end.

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

## Demo & Portfolio Limitations

1. **Pay-at-Pickup Only**: Quick Pick tracks reservation totals (`totalMinor`) for in-store settlement; no online card/UPI payment gateway or courier delivery dispatch is included in this MVP freeze.
2. **Soft-Disable Product Policy (Historical Order Integrity)**: Merchants add, edit, restock, and toggle availability (`Enable` / `Disable` via `PATCH /api/products/:id`) rather than hard-deleting products (`DELETE /api/products/:id` is intentionally omitted). Because `OrderItem.productId` enforces `onDelete: Restrict` in PostgreSQL (`apps/api/prisma/schema.prisma`), soft-disabling hides discontinued items from customer storefronts while keeping all past order line items, receipts, and sales analytics intact.
3. **Physical Hardware QA**: Automated verification ran across unit Jest suites, live PostgreSQL integration tests, Expo Web Playwright specs, and Android `--no-bytecode` bundle exports; live physical Android testing over ADB/Expo Go remains pending an attached phone.
4. **Seeded Inventory Scope**: Initial city data seeds 5 Indian cities, 6 shops, and 17 products; searching unlisted cities or unavailable bundles triggers honest clarification prompts rather than fabricated results.
5. **Windows Bytecode Export Note**: Windows Smart App Control can block local unsigned `hermesc.exe` bytecode spawning; use EAS Build (or Linux/macOS runners) for production `.aab`/`.apk` compilation, and switch in-memory rate limiting to Redis before multi-replica horizontal backend scaling.

---

## Production Deployment Prerequisites

Before deploying outside local development:
1. Run `npm.cmd --workspace=apps/api run prisma:deploy` against the target PostgreSQL instance.
2. Set `NODE_ENV=production` and a high-entropy `JWT_SECRET` (>= 32 random chars) plus production `DATABASE_URL`, `CORS_ORIGINS`, and optional `GEMINI_API_KEY`.
3. Terminate TLS/HTTPS at a reverse proxy or managed platform ingress.
4. For multi-instance horizontal backend scaling, move the in-memory sliding-window rate limiter (`apps/api/src/common/middleware/rate-limit.middleware.ts`) to shared Redis storage.
5. For Android/iOS native releases, build with EAS Build or native macOS/Linux CI toolchains (Windows hosts with restrictive Smart App Control policies can block unsigned `hermesc.exe` bytecode spawning locally).
