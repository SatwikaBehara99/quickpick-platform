# Quick Pick — Production Deployment Guide

> **Scope:** Production architecture, hosting comparison, step-by-step monorepo deployment, Expo EAS Android release workflow, database strategy, security hardening roadmap, and rollback procedures for Quick Pick (`apps/api`, `apps/web`, `apps/mobile`, `apps/merchant-mobile`, `packages/shared-types`, `packages/validation`).
> **Note:** No production infrastructure is provisioned by this document. Replace all `<placeholder>` values with real provisioned hostnames and secrets stored strictly in your hosting provider's secret manager.

---

## 1. Recommended Production Architecture (India Launch)

Quick Pick is a TypeScript monorepo (`npm` workspaces) with four deployable targets and two shared internal workspace packages:

1. **Web Platform (`apps/web` — Next.js 16)**: Unified Customer storefront, Merchant dashboard (`/merchant`), and Admin console (`/admin`) hosted on an edge-cached Node/Next.js host (**Vercel**).
2. **Backend API (`apps/api` — NestJS 11 Modular Monolith)**: Serves `/api/*`, JWT RBAC, Prisma PostgreSQL queries, sliding-window rate limiting, and backend-only Google Gemini AI smart search (`POST /api/ai/smart-search`) from a region close to Indian users (**Singapore** on Render/Railway or **Mumbai `asia-south1`** on Google Cloud Run).
3. **Managed PostgreSQL**: Hosted in **AWS Mumbai (`ap-south-1`)** via **Neon** or **Supabase** to keep relational read/write latency low and satisfy Indian data residency expectations.
4. **Mobile Applications (`apps/mobile` & `apps/merchant-mobile` — Expo SDK 58)**: Built into signed Android App Bundles (`.aab`) / test APKs via **Expo EAS Build** and distributed separately on Google Play Store (`com.quickpick.customer` and `com.quickpick.merchant`).

```text
  [Customer Browser / Web] ──HTTPS──▶ Vercel Edge/Next.js (apps/web)
  [Merchant / Admin Web]                     │
                                             ▼  NEXT_PUBLIC_API_URL (HTTPS)
  [Customer Android App]  ──HTTPS──▶ NestJS API (apps/api @ Mumbai / Singapore)
  [Merchant Android App]   EXPO_PUBLIC_API_URL     ├──▶ Managed PostgreSQL (ap-south-1 Mumbai)
                                                   └──▶ Google Gemini API (server-side only)
```

---

## 2. Hosting Comparison & Cost Estimates (Initial India Launch)

> **Important commercial-use note:** Free tiers that explicitly prohibit commercial revenue workloads (such as Vercel Hobby) or auto-sleep on idle traffic (Render Free, Neon Free, Supabase Free) are suitable only for **staging/QA**, not paying customer/merchant production traffic.

### A. Next.js Web (`apps/web`)
| Provider | Free / Staging Tier | Production Tier | India Edge / Latency | Monorepo Fit & Notes |
| --- | --- | --- | --- | --- |
| **Vercel** *(Recommended)* | Hobby `$0/mo` *(non-commercial only)* | **Pro `$20/mo`** per seat *(includes `$20` usage credit, commercial use allowed)* | Global CDN + Mumbai edge PoPs | First-class Next.js 15 support, instant rollback, automatic preview PR builds |
| **Cloudflare Pages / Workers** | Free `$0/mo` | Workers Paid `$5/mo` | Global edge including Indian PoPs | Very economical, requires OpenNext adapter testing for Next.js 15 features |
| **Render Web Service** | Free `$0/mo` *(sleeps after 15m idle)* | Starter `$7/mo` *(always-on, Singapore)* | Singapore (`~45–75 ms` to India) | Simple SSR container deploy, lacks edge static/ISR distribution |

### B. NestJS Backend API (`apps/api`)
| Provider | Free / Staging Tier | Production Tier | Closest Region to India | Notes |
| --- | --- | --- | --- | --- |
| **Render** *(Easiest MVP)* | Free `$0/mo` *(512 MB, sleeps after 15m)* | Starter `$7/mo` (`0.5 vCPU / 512 MB`) or Standard `$25/mo` (`1 vCPU / 2 GB`) + Workspace (`$0` Hobby / `$25` Pro) | **Singapore** | Flat predictable pricing, zero cold-start spin-down on Starter+ |
| **Railway** | `$5/mo` trial/Hobby base credit | **Hobby `$5/mo`** or **Pro `$20/mo`** usage-credited | **Singapore (`asia-southeast1`)** | Very clean monorepo root/watch-path deploys, usage-billed CPU/RAM |
| **Google Cloud Run** *(Best India latency)* | Permanent free tier (`2M req/mo`) | Pay-per-use; add `min-instances=1` (~`$15–$30/mo` for 1 vCPU/512 MB) to avoid cold starts | **Mumbai (`asia-south1`) & Delhi (`asia-south2`)** | Native Indian data residency; requires `Dockerfile` & GCP setup |

### C. Managed PostgreSQL (`quickpick`)
| Provider | Free / Staging Tier | Production Tier | India Region | Backup / PITR |
| --- | --- | --- | --- | --- |
| **Neon** *(Recommended)* | Free `$0/mo` *(1 GB storage, 100 CU-hr, pauses after 5m idle)* | **Launch** pay-as-you-go (`$0.106/CU-hr`, `$0.35/GB-mo`, typ. `~$15–$25/mo`; disable scale-to-zero for prod) | **AWS Mumbai (`ap-south-1`)** | **7-day Point-in-Time Restore** on Launch (`30d` on Scale) + copy-on-write DB branching |
| **Supabase** | Free `$0/mo` *(500 MB, pauses after 7d inactivity)* | **Pro `$25/mo`** *(8 GB disk, `$10` compute credit included, no auto-pause)* | **AWS Mumbai (`ap-south-1`)** | Daily backups (7 days retention) + built-in PgBouncer pooler |

### D. Expo Mobile Android Builds (`apps/mobile` & `apps/merchant-mobile`)
| Service | Free Tier | Paid Tier | Notes |
| --- | --- | --- | --- |
| **Expo EAS Build** | **Free `$0/mo`**: up to **15 Android builds/month** *(shared/low-priority queue, 45m timeout)* | **Starter `$19/mo`** (`$45` build credits, priority workers, ~`$1/build`) | Eliminates Windows Smart App Control (`hermesc.exe`) block; signs Play Store `.aab` artifacts in the cloud |
| **Google Play Console** | — | **`$25` one-time developer registration** | Required once to publish Customer and Merchant Android apps |

### Estimated Monthly Cost Summary
- **Staging / Closed Beta Proof-of-Concept**: **`$0–$5/month`** (Render/Neon free tiers + Vercel Hobby non-commercial + EAS Free) — *contains idle sleep pauses; never use for live shop operations*.
- **Lean Commercial Production Launch (Recommended MVP)**: **`~$42–$65/month`**
  - Vercel Pro: `$20/mo` (or Cloudflare Pages/Workers `$5/mo` alternative)
  - Render Starter/Railway Hobby in Singapore: `$7–$15/mo`
  - Neon Launch (Mumbai `ap-south-1`, always-on compute) or Supabase Pro: `$15–$25/mo`
  - Gemini API (`gemini-3.5-flash-lite` text JSON intent only): pay-as-you-go free tier / low single-digit USD at MVP volumes
  - Expo EAS Build: `$0/mo` (within 15 Android builds/month)

---

## 3. Monorepo Build & Runtime Dependencies

Before deploying, confirm how the six workspaces compile:

- `packages/shared-types` & `packages/validation` compile to `dist/` via TypeScript (`npm run build:packages`). Both `apps/api` and `apps/web` depend on these compiled outputs.
- **Root build order requirement**: Always execute `npm ci` at the repository root so workspace symlinks resolve, then build shared packages **before** building `apps/api` or `apps/web`:
  1. `npm run build:packages`
  2. `npm --workspace=apps/api run prisma:generate`
  3. `npm --workspace=apps/api run build` (for API) or `npm --workspace=apps/web run build` (for Web)
- **Runtime Node.js requirement**: `node >= 20.0.0`, `npm >= 10.0.0` (verified locally on Node `v24.21.0`).
- **Asset & Upload Footprint**: Quick Pick currently stores `Product.imageUrl` as an optional URL string (`CreateProductDto`). No local disk uploads (`multer`) are required on API containers.

---

## 4. Exact Production Deployment Steps

### Step 1 — Provision PostgreSQL & Apply Migrations
1. Create a managed PostgreSQL 16/17 database in **AWS Mumbai (`ap-south-1`)** with SSL enforced (`?sslmode=require`).
2. Copy the **direct (non-pooled)** PostgreSQL connection URI for migrations and the **pooled** URI (if using PgBouncer) for runtime traffic.
3. From a secure CI runner or jump box with `DATABASE_URL` pointing to production:
   ```bash
   npm ci
   npm --workspace=apps/api run prisma:generate
   npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
   ```
4. **NEVER run `npm --workspace=apps/api run prisma:seed` in production.** `seed.ts` inserts local development customers, demo shops, and accounts sharing the default dev seed password.

### Step 2 — Provision the First Production Admin Account Safely
Quick Pick blocks public `ADMIN` self-registration (`/api/auth/register/*` rejects non-whitelisted fields and restricts public signups to `CUSTOMER` and `MERCHANT`). Additionally, `apps/api/prisma/seed.ts` automatically aborts if `NODE_ENV=production` is set.

Provision your first production administrator using the dedicated CLI bootstrap script (`apps/api/prisma/bootstrap-admin.ts`) without putting passwords in shell history or CLI arguments:
```bash
# Option A (Recommended): Interactive masked TTY prompt (nothing hits shell history or process args)
npm --workspace=apps/api run prisma:bootstrap-admin

# Option B: Pipe password via stdin or read from a restricted 0600 temp file (unlink immediately after)
BOOTSTRAP_ADMIN_EMAIL="<ops-admin@your-domain>" \
BOOTSTRAP_ADMIN_NAME="Platform Administrator" \
BOOTSTRAP_ADMIN_PASSWORD_FILE="/run/secrets/quickpick_admin_pw" \
npm --workspace=apps/api run prisma:bootstrap-admin
```
Safety guarantees built into `bootstrap-admin`:
- Rejects `--password` / `-p` CLI arguments so passwords never leak into OS process listings (`ps`).
- Supports masked TTY input, `--password-stdin`, `BOOTSTRAP_ADMIN_PASSWORD_FILE`, or sealed CI runtime secrets (never pass literal `BOOTSTRAP_ADMIN_PASSWORD="..."` inline in interactive shell history).
- Enforces `>= 12`-character mixed-case + numeric + symbol complexity and rejects demo passwords/domains (`@quickpick.local` and dev seed defaults).
- Hashes passwords with `bcryptjs` (cost `12`) and **never** logs passwords, hashes, or DB URIs.
- Refuses duplicate creation or overwriting if any user already exists for that email.

### Step 3 — Deploy Backend API (`apps/api`)
Configure the API service with **Repository Root** as the build context:
- **Build Command**:
  ```bash
  npm ci && npm run build:packages && npm --workspace=apps/api run prisma:generate && npm --workspace=apps/api run build
  ```
- **Start Command**:
  ```bash
  node apps/api/dist/main.js
  ```
- **Required Production Env Vars**: `NODE_ENV=production`, `PORT`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGINS`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`, `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS` (see `docs/production-environment-variables.md`).
- **Health Check Endpoint**: `GET /api/health` (verify `status: "ok"` and `database: "connected"` over HTTPS).

### Step 4 — Deploy Web App (`apps/web`)
Configure the Web project (Vercel or Render/Cloud Run):
- **Root Directory / Context**: Repository root (or ensure monorepo workspace resolution works with `transpilePackages` in `apps/web/next.config.ts`).
- **Build Command**:
  ```bash
  npm ci && npm run build:packages && npm --workspace=apps/web run build
  ```
- **Start Command** *(non-Vercel)*: `npm --workspace=apps/web run start`
- **Build-Time Env Var**: `NEXT_PUBLIC_API_URL=https://<your-api-domain>/api` (must be defined **before** building because Next.js inlines `NEXT_PUBLIC_*` into client bundles).
- After receiving the assigned HTTPS web domain (`https://<your-web-domain>`), update `CORS_ORIGINS` on `apps/api` to exact origin(s) with no trailing slash and redeploy/reload the API.

### Step 5 — Build Mobile Production Binaries (`apps/mobile` & `apps/merchant-mobile`)
1. Authenticate Expo EAS CLI (`npx eas-cli@latest login`) and initialize project IDs inside each app directory (`apps/mobile` and `apps/merchant-mobile`) — keep `com.quickpick.customer` and `com.quickpick.merchant` strictly separate.
2. Add an `eas.json` per mobile app specifying:
   - `preview` profile (`"distribution": "internal"`, `"android": { "buildType": "apk" }`) for closed physical Android device testing before store release.
   - `production` profile (`"android": { "buildType": "app-bundle" }`) with `EXPO_PUBLIC_API_URL=https://<your-api-domain>/api`.
3. Add app icon (`1024x1024` PNG), adaptive foreground icon, splash assets, Google Play Data Safety declarations (location usage for `com.quickpick.customer`), and hosted privacy policy URL.
4. Build and submit:
   ```bash
   # Customer App (inside apps/mobile)
   npx eas build --platform android --profile preview
   npx eas build --platform android --profile production

   # Merchant App (inside apps/merchant-mobile)
   npx eas build --platform android --profile preview
   npx eas build --platform android --profile production
   ```
5. Complete physical Android device QA (offline restart, hardware GPS fix, soft-keyboard IME, background resume, dark/light theme) on the `preview` APK **before** submitting the `.aab` to Google Play Internal Testing / Production.

---

## 5. Production Security Hardening & Scaling Architecture

The following security controls are implemented in `apps/api`:

1. **Bounded Reverse-Proxy Trust (`apps/api/src/config/security.config.ts`, `app.bootstrap.ts`)**:
   - **Exact Single-Proxy Deployment Assumption**: Quick Pick assumes **one** trusted TLS-terminating platform reverse proxy (Render edge, Railway proxy, OR Google Cloud Run edge) sits immediately in front of the NestJS API, and the underlying API container port is not bypassed directly by untrusted traffic.
   - Express configures `app.set('trust proxy', 1)` outside `development`/`test` (`0` locally), rejecting blanket `TRUST_PROXY=true` or `*` and restricting hops to `0–3`. Under `1` hop, Express sets `req.ip` from the right-most proxy-appended `X-Forwarded-For` entry so spoofed leftmost client headers cannot bypass IP rate limits.
   - If you later add an upstream CDN proxy (e.g., Cloudflare in front of Render), update `TRUST_PROXY=2` only after verifying both hops strip untrusted forwarding headers.
2. **Single-Instance Rate Limiting & Redis Migration Path (`rate-limit.middleware.ts`)**:
   - Protects `/api/auth/login`, `/api/auth/register`, `/api/orders/merchant/verify-pickup` (tighter `RATE_LIMIT_AUTH_MAX`, default `30`), and `/api/ai/smart-search` (`RATE_LIMIT_MAX`, default `60`).
   - Normalizes IPv6-mapped IPv4 addresses (`::ffff:`), emits `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After`, and bounds bucket memory with stale + oldest eviction (`5000` max buckets).
   - **Scaling Limit**: In-memory buckets reset on container restarts and are not shared across multiple API instances. **Before horizontally scaling `apps/api` to `>1` replica**, migrate `createSensitiveRateLimiter` to a shared **Redis / Upstash Redis** sliding-window store (`@nestjs/throttler` + Redis storage).
3. **Health Readiness (`health.controller.ts`)**:
   - `GET /api/health` throws HTTP `503 Service Unavailable` with `{ status: "degraded", database: "disconnected" | "unreachable" }` whenever PostgreSQL is unavailable so load balancers isolate unhealthy instances.
4. **Swagger Gating (`main.ts` / `app.bootstrap.ts`)**:
   - Swagger UI (`/api/docs`) is disabled by default outside development/test and is mounted only if `ENABLE_SWAGGER=true`.
5. **Fail-Fast JWT & CORS Configuration (`security.config.ts`, `auth.module.ts`, `jwt-auth.guard.ts`)**:
   - Rejects startup outside `development`/`test` if `JWT_SECRET` is missing, shorter than `32` chars, or set to dev defaults, and removes dev fallback secrets from `JwtAuthGuard`.
   - Rejects startup outside `development`/`test` if `CORS_ORIGINS` is empty, contains `*`, uses `http://`, or targets `localhost`/`127.0.0.1`.
   - Sets `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, and disables `x-powered-by`.
6. **Structured Logging & Error Monitoring (`structured-logger.ts`, `all-exceptions.filter.ts`)**:
   - Emits JSON log lines outside `development`/`test` with `x-request-id` correlation headers and automatic redaction of `password`, `passwordHash`, `token`, `accessToken`, `authorization`, `JWT_SECRET`, `GEMINI_API_KEY`, and `DATABASE_URL`.
   - `AllExceptionsFilter` catches unhandled non-HTTP exceptions and returns sanitized `{ statusCode: 500, message: "Internal server error", requestId }` responses without leaking SQL or stack traces.
   - **Observability Recommendations (Zero Added Paid SDKs Now)**: Retain Render/Railway/Cloud Run stdout JSON logs via a free-tier log sink or self-hosted Grafana Loki/Promtail; enable an external error-tracking webhook or Sentry SDK post-launch if team alerting budgets are approved.

---

## 6. Database Backup, Recovery & Rollback Procedures

### Database Backup & Recovery Strategy
- **Automated Backups**: Enable continuous WAL archiving / Point-in-Time Restore (7-day minimum on Neon Launch or daily snapshots + PITR on Supabase Pro).
- **Pre-Migration Backup Snapshot**: Before any production release containing a new `apps/api/prisma/migrations/*` folder, create a named Neon branch / manual snapshot (`pre-release-YYYYMMDD`).
- **Data Safety Rules**: Only **additive, backwards-compatible** Prisma migrations may be deployed. Avoid destructive `DROP COLUMN` / table renames in the same release as old code.

### Rollback Procedures
1. **Web (`apps/web`) Rollback**:
   - In Vercel (or host dashboard), re-promote the previous known-good production deployment (`Instant Rollback` takes `< 30 seconds`). No rebuild required unless `NEXT_PUBLIC_API_URL` changed.
2. **Backend API (`apps/api`) Rollback**:
   - Re-deploy the previous immutable release commit / container image in Render / Railway / Cloud Run.
   - **Important:** Because Prisma migrations should stay additive, the previous API release remains schema-compatible with the migrated database.
3. **Database Schema Rollback (Last Resort Only)**:
   - **Prefer forward-fix migrations** (`npx prisma migrate deploy`) over reverting schemas so post-deploy customer orders are never lost.
   - Only if a release caused critical data corruption, restore the named pre-migration PITR snapshot/branch taken in step 1 and export any post-deploy orders first if recoverable.
4. **Mobile (`apps/mobile`, `apps/merchant-mobile`) Rollback**:
   - Mobile binaries already installed on users' phones cannot be forcibly downgraded via Store. Maintain backwards-compatible REST API contracts (`v1` / optional fields) or halt rollout percentage in Google Play Console while shipping an expedited EAS patch release.
