# Quick Pick (`quickpick-platform`)

**QuickPick — AI-assisted local shop discovery and pre-order pickup platform**

### Overview & Real-World Problem
Neighborhood brick-and-mortar shops (bakeries, grocers, cafes, pharmacies, and specialty stores) lose local foot traffic when shoppers cannot quickly check which nearby stores actually stock specific items or avoid waiting at the counter—while hyperlocal delivery apps charge steep commissions and courier markups.

**Quick Pick** solves this with a zero-delivery, **pickup-first local commerce platform**:
- Shoppers search naturally (for example, *"Find 2 sourdough loaves within 5 km"* or *"I need bread and eggs from the same shop"*), see **live PostgreSQL inventory** from approved nearby stores, reserve items for a chosen pickup slot (**Pay at Pickup**), and verify collection at the counter using a **6-digit pickup code**.
- Merchants operate a full real-time fulfillment dashboard across Web and Mobile without sharing customers' pickup codes until counter handoff.
- Admins verify shops, moderate catalogs, govern accounts, and monitor platform-wide pickup reservations.

> **Current Project Stage:** Hardened multi-portal portfolio MVP across NestJS API, PostgreSQL + Prisma, independent Next.js Web portals (Customer `:3000`, Merchant `:3001`, Admin `:3002`), Customer Expo App, and Merchant Expo App.

---

## AI Smart Search Architecture (`POST /api/ai/smart-search`)

1. **Backend-Only Structured Intent (`@google/genai`)**: `GeminiIntentService` keeps `GEMINI_API_KEY` strictly on the NestJS server (`GEMINI_MODEL=gemini-3.5-flash-lite` by default) and coerces natural-language prompts into validated JSON: `productQuery`, `keywords[]`, `requestedItems[]`, `quantity`, `unit`, `radiusKm` (`1–10 km`, defaulting `"near me"` / `"nearby"` queries to `5 km`), `locationPreference`, and `pickupSlotId`.
2. **Reliable Deterministic Fallback**: If `GEMINI_API_KEY` is unset, timed out, rate-limited, or returns malformed output, `AiService` seamlessly invokes deterministic rule extraction (`deterministic-intent.util.ts`) and notifies the UI honestly.
3. **Grounded PostgreSQL Execution**: AI never writes SQL and never fabricates prices or inventory. `AiService` queries PostgreSQL for `APPROVED` shops and `APPROVED` products, applies Haversine distance filtering (`radiusKm`), and on multi-item requests (`"bread and eggs from the same shop"`) excludes partial stores missing any requested item.

---

## Applications

1. **Customer Website** (`http://localhost:3000` via `npm.cmd run dev:web` — `/`, `/customer`, `/customer/shops/[id]`, `/customer/orders`, `/customer/orders/confirmation`, `/customer/profile`, `/support`) — Search-first discovery, natural-language shopping list builder (catalog items + `CUSTOM_TEXT` requests), Gemini Smart Search + deterministic fallback with configurable 1–10 km radius & same-shop matching, city/geolocation filtering, persistent cart, `Ready By` / `Pickup At` slot selection & schedule negotiation, `CASH_AT_SHOP` or `UPI_DEMO` (portfolio simulation), order history, notifications polling (every 5s/15s), self-service cancellation, support tickets, and 6-digit pickup pass (`CONFIRMED` onward).
2. **Merchant Website** (`http://localhost:3001` via `npm.cmd run dev:merchant` — `/merchant`, `/merchant/profile`) — Independent merchant session, shop onboarding & profile editing (`POST /api/shops`, `PATCH /api/shops/:id`), live 5-second order queue auto-refresh, status transitions (`PENDING -> CONFIRMED -> PREPARING -> READY_FOR_PICKUP -> PICKED_UP`), counter pickup verification, catalog CRUD, and store open/closed toggle.
3. **Admin Console** (`http://localhost:3002` via `npm.cmd run dev:admin` — `/admin`) — Independent admin session, PostgreSQL-backed overview metrics, shop approval/suspension/rejection, customer & merchant account governance, order oversight, simulated payments log, support ticket resolution, activity audit logs, product moderation, and analytics.
4. **Customer Mobile App** (`apps/mobile`) — Dedicated Expo React Native customer app with search-first home, shopping list builder, `expo-location` GPS discovery, Gemini Smart Search (radius & same-shop bundle support), shop catalogs, persistent isolated cart, `CASH_AT_SHOP` / `UPI_DEMO` checkout, `expo-secure-store` JWT persistence, order history (20s polling) & live order status (5s polling), self-service cancellation, vector tab navigation, and Light/Dark themes.
5. **Merchant Mobile App** (`apps/merchant-mobile`) — Dedicated Expo React Native partner app with strict `MERCHANT`-role login gate, shop creation onboarding & profile editor, multi-shop switching, 6-second active order queue polling, daily metrics, order acceptance/preparation workflow, 6-digit pickup code verification, product/stock CRUD modal, store open/closed toggle, vector tab navigation, and Light/Dark themes.
6. **Backend API** (`apps/api`) — NestJS Modular Monolith (`AuthModule`, `ShopsModule`, `CatalogModule`, `OrdersModule`, `NotificationsModule`, `SupportModule`, `AdminModule`, `AiModule`, `HealthModule`) with Prisma ORM (`postgresql`), JWT + `@Roles(...)` RBAC, atomic stock/order transactions, pickup OTP brute-force cooldown & rate limiting, shop ownership governance, Swagger OpenAPI (`/api/docs` disabled by default outside dev/test), and backend-only `@google/genai` smart search.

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
- **Fail-fast production security config:** Outside explicit `NODE_ENV=development` or `NODE_ENV=test` (including unset `NODE_ENV`), the API refuses to start if `JWT_SECRET` is missing, shorter than 32 characters, or set to a default placeholder, requires explicit HTTPS `CORS_ORIGINS`, disables Swagger by default (`ENABLE_SWAGGER`), and blocks dev seeding.
- **Unverified pickup code privacy:** Customers see their 6-digit `pickupCode` starting at `CONFIRMED` through `PICKED_UP`; Merchant and Admin endpoints mask `pickupCode` as `••••••` until counter verification (`PICKED_UP`) completes.
- **Pay-at-Pickup & Demo UPI model:** Quick Pick supports `CASH_AT_SHOP` (Pay at Pickup) and `UPI_DEMO` (portfolio simulation only; no real money transfers or external payment gateways).

---

## Local Prerequisites & Setup

### Verified Local Tooling
- **Node.js:** `>= 20.x` (verified on `v24.21.0`)
- **npm:** `>= 10.x` (`11.19.0`; use `npm.cmd` / `npx.cmd` in Windows PowerShell if execution policy blocks `.ps1` wrappers)
- **PostgreSQL:** `17.x` (local host PostgreSQL server with `psql` on `PATH`)

### 1. Database Creation (Once PostgreSQL Service is Running)
```powershell
$env:PGCLIENTENCODING = "UTF8"
psql -U postgres -c "CREATE DATABASE quickpick ENCODING 'UTF8';"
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
| `apps/api` | `JWT_SECRET`, `JWT_EXPIRES_IN` | HS256 signing secret (>= 32 chars enforced outside dev/test) and TTL |
| `apps/api` | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS` | Backend-only Gemini API key, model (`gemini-3.5-flash-lite`), and timeout |
| `apps/api` | `RATE_LIMIT_MAX`, `RATE_LIMIT_AUTH_MAX`, `RATE_LIMIT_WINDOW_MS` | Sliding-window limits for AI/API and auth/pickup endpoints |
| `apps/web` | `NEXT_PUBLIC_API_URL` | Public NestJS API base URL (`http://localhost:4000/api`) |
| `apps/mobile` | `EXPO_PUBLIC_API_URL` | API base URL (`localhost` auto-resolves to LAN host IP in Expo Go) |
| `apps/merchant-mobile` | `EXPO_PUBLIC_API_URL` | API base URL (`localhost` auto-resolves to LAN host IP in Expo Go) |

### 5. Run Applications
```powershell
# Backend API (http://localhost:4000/api, Swagger: http://localhost:4000/api/docs)
npm.cmd run dev:api

# Independent Web Portals (or consolidated on a single Next.js dev server)
npm.cmd run dev:web       # Customer Web: http://localhost:3000
npm.cmd run dev:merchant  # Merchant Web: http://localhost:3001
npm.cmd run dev:admin     # Admin Web:    http://localhost:3002

# Customer Mobile App (Expo on port 8081)
npm.cmd run dev:mobile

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

1. **Pay-at-Pickup & Simulated UPI Only**: Quick Pick supports Pay at Pickup (`CASH_AT_SHOP`) and explicitly labeled `UPI_DEMO` portfolio payment simulation; no real card/UPI payment gateway or courier dispatch is included.
2. **Soft-Disable Product Policy (Historical Order Integrity)**: Merchants add, edit, restock, and toggle availability (`Enable` / `Disable` via `PATCH /api/products/:id`) rather than hard-deleting products (`DELETE /api/products/:id` is intentionally omitted). Because `OrderItem.productId` enforces `onDelete: Restrict` in PostgreSQL (`apps/api/prisma/schema.prisma`), soft-disabling hides discontinued items from customer storefronts while keeping all past order line items, receipts, and sales analytics intact.
3. **Physical Hardware QA**: Automated verification covers backend/mobile Jest unit suites, Web Playwright suites, and bundle exports; physical Android device QA over Expo Go or EAS `.apk` builds should be verified on target hardware before public distribution.
4. **Seeded Inventory Scope**: The development seed (`apps/api/prisma/seed.ts` + `vizianagaram-merchants.ts`) provides 6 Indian cities, 18 shops, and 85 products; searching unlisted cities or unavailable bundles triggers honest clarification prompts rather than fabricated results.
5. **Windows Bytecode Export Note**: Windows Smart App Control can block local unsigned `hermesc.exe` bytecode spawning; use EAS Build (`npm.cmd --workspace=apps/mobile run build:android:preview` and `npm.cmd --workspace=apps/merchant-mobile run build:android:preview`) or Linux/macOS runners for production `.aab`/`.apk` compilation, and switch in-memory rate limiting to Redis before multi-replica horizontal backend scaling.

---

## Production Deployment Prerequisites

Before deploying outside local development:
1. Run `npm.cmd --workspace=apps/api exec -- prisma migrate deploy` against the target PostgreSQL instance, and provision the initial administrator via `npm.cmd --workspace=apps/api run prisma:bootstrap-admin`.
2. Set `NODE_ENV=production`, `JWT_SECRET` (>= 32 random chars), `DATABASE_URL`, explicit HTTPS `CORS_ORIGINS`, `TRUST_PROXY=1` (or exact proxy hop count), and optional `GEMINI_API_KEY`.
3. Terminate TLS/HTTPS at a reverse proxy or managed platform ingress.
4. For multi-instance horizontal backend scaling, move the in-memory sliding-window rate limiter (`apps/api/src/common/middleware/rate-limit.middleware.ts`) and pickup attempt cooldown map to shared Redis storage.
5. For Android/iOS native releases, build with EAS Build or native macOS/Linux CI toolchains (external HTTPS `EXPO_PUBLIC_API_URL` is enforced on non-dev release builds).

---

## License

For portfolio review and evaluation. Replace with an OSI license file (such as MIT) before accepting external open-source contributions.
