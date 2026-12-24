# Quick Pick — Production Launch Checklist

Use this sign-off checklist before routing real customer, merchant, or admin traffic to production.

---

## 1. Monorepo Build & Release Gates
- [ ] Latest target branch merged cleanly after full review (`main` / release tag).
- [ ] `npm run typecheck` passes across all 6 workspaces.
- [ ] `npm --workspace=apps/api run test` Jest suite passes cleanly.
- [ ] `npm --workspace=apps/mobile run test` and `npm --workspace=apps/merchant-mobile run test` pass cleanly.
- [ ] `npm run build:packages` executes before building `apps/api` and `apps/web`.
- [ ] `npm --workspace=apps/api run build` and `npm --workspace=apps/web run build` succeed with production env vars set.

## 2. Production Security & Secret Audit
- [ ] `JWT_SECRET` is a newly generated `>= 32`-byte cryptographically random secret (`NODE_ENV=production` verified).
- [ ] `DATABASE_URL` uses unique production credentials and TLS (`?sslmode=require`).
- [ ] `GEMINI_API_KEY` lives **only** in `apps/api` backend runtime secrets; verified absent from `apps/web/.next` and Expo JS bundles.
- [ ] `CORS_ORIGINS` contains exact production HTTPS web origins only (no `*`, no trailing `/`, no `localhost`).
- [ ] Pre-launch hardening verified in code (`feature/QP-12-production-deployment`):
  - [x] Express `trust proxy` configured cleanly (`TRUST_PROXY=1` single hop default outside dev/test; blanket `true` rejected).
  - [x] Single-instance rate limiter improved (`RATE_LIMIT_AUTH_MAX`, IPv6 normalization, bounded bucket eviction, `X-RateLimit-Reset`). Migrate to Redis/Upstash **before** scaling `apps/api` beyond 1 replica.
  - [x] Swagger `/api/docs` disabled by default in `NODE_ENV=production` (`ENABLE_SWAGGER=true` required for opt-in).
  - [x] `GET /api/health` returns HTTP `503` when `database !== 'connected'`.
  - [x] Structured redacted JSON logging, `x-request-id` headers, and `AllExceptionsFilter` enabled.
- [ ] Optional post-launch observability: wire stdout JSON logs to a free/self-hosted log sink or Sentry once approved.

## 3. Database, Migrations & Admin Provisioning
- [ ] Managed PostgreSQL provisioned in **AWS Mumbai (`ap-south-1`)** with automated backups / 7-day PITR enabled.
- [ ] Named pre-deploy database snapshot/branch taken before running migrations.
- [ ] Schema initialized strictly via `npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma`.
- [ ] Confirmed `prisma/seed.ts` was **NOT** run in production (`seed.ts` blocks `NODE_ENV=production` execution; zero default development seed accounts or fake stores present).
- [ ] Real production `ADMIN` user provisioned via `npm --workspace=apps/api run prisma:bootstrap-admin`; Admin login & password hygiene verified.
- [ ] Reference production `City` records inserted for target launch cities (`Bengaluru`, etc.).

## 4. Networking, TLS & API Health
- [ ] HTTPS TLS certificates valid for both `https://<your-web-domain>` and `https://<your-api-domain>`.
- [ ] `GET https://<your-api-domain>/api/health` returns `200 OK` with `"database": "connected"`.
- [ ] Browser preflight (`OPTIONS`) from `https://<your-web-domain>` succeeds without CORS errors.
- [ ] `POST /api/ai/smart-search` tested live in production with `GEMINI_API_KEY` and verified with deterministic fallback when simulated offline.

## 5. Android EAS Production Build & Physical Device QA
- [ ] `eas.json` configured with `preview` (`.apk`) and `production` (`.aab`) profiles and `EXPO_PUBLIC_API_URL=https://<your-api-domain>/api`.
- [ ] Store icons, adaptive icons (`#0F172A`), splash assets, and Google Play signing keystores configured cleanly for `com.quickpick.customer` and `com.quickpick.merchant`.
- [ ] **Physical Android device QA completed on `preview` APK** *(currently pending local device)*:
  - [ ] Cold start offline retains authenticated JWT without crashing or logging the user out.
  - [ ] Customer location permission prompt (`ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`) works cleanly when granted or denied.
  - [ ] Soft keyboard does not obscure login, verification code, or product modal inputs.
  - [ ] Light/Dark theme persistence and back navigation behave smoothly across cold launches.
- [ ] Google Play Data Safety form & Privacy Policy URL published matching Android permissions.

## 6. Post-Deploy Production Smoke Test (End-to-End)
- [ ] Sign up / log in as a Customer, verify nearby `APPROVED` + `isOpen=true` shop discovery.
- [ ] Place a real pre-order, confirm atomic stock decrement in PostgreSQL, receive 6-digit `pickupCode`.
- [ ] Log in as Merchant (`MERCHANT` role), confirm cross-merchant isolation, transition `PENDING -> CONFIRMED -> PREPARING -> READY_FOR_PICKUP`.
- [ ] Verify pickup code (`POST /api/orders/merchant/verify-pickup`) -> confirms `PICKED_UP`, rejects duplicate verification, updates order status.
- [ ] Log in as `ADMIN` (`/admin`), confirm `CUSTOMER`/`MERCHANT` tokens receive `403`, confirm shop approval/suspension and metrics work.
- [ ] Clean up any smoke-test merchant/shop/order records used during launch validation.

## 7. Rollback Readiness Verified
- [ ] Previous production Web deployment ID verified for 1-click rollback.
- [ ] Previous API release image/commit verified runnable against the additive PostgreSQL schema.
- [ ] Database snapshot restore procedure reviewed by the on-call engineer.
