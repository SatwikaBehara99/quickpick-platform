# Quick Pick — Production Environment Variables Reference

> **Security Rule:** NEVER commit `.env`, `.env.local`, `service-account.json`, keystores, or real credentials to Git. Configure production variables strictly inside your cloud host's encrypted Secrets UI or EAS Secrets.

---

## 1. Secret Classification Across Workspaces

| Workspace | Secret Variables? | Build-Time vs Runtime | Host |
| --- | --- | --- | --- |
| `apps/api` | **Yes** (`DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`) | Runtime | API Server (Render / Railway / Cloud Run) |
| `apps/web` | **No** (public `NEXT_PUBLIC_*` only) | **Build-time** (`next build`) | Web Host (Vercel / Pages) |
| `apps/mobile` | **No** (public `EXPO_PUBLIC_*` only) | **Build-time** (EAS Metro bundle) | Expo EAS Build (`com.quickpick.customer`) |
| `apps/merchant-mobile` | **No** (public `EXPO_PUBLIC_*` only) | **Build-time** (EAS Metro bundle) | Expo EAS Build (`com.quickpick.merchant`) |
| `packages/shared-types` | None | Build-time TS | Shared package (`dist/`) |
| `packages/validation` | None | Build-time TS | Shared package (`dist/`) |

---

## 2. Backend API (`apps/api`) Environment Variables

| Variable | Required | Production Requirement / Example Format | Confidential? | Notes |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | **Yes** | `production` | No | Enables strict security guards, HSTS, JSON logs, and Swagger opt-out |
| `PORT` | Recommended | `4000` *(or host-injected `PORT`)* | No | `configureApp` binds to `PORT` (defaults to `4000`) |
| `TRUST_PROXY` | Recommended | `1` *(single reverse proxy hop)* | No | Bounded integer `0–3` (rejects `true`/`*`); defaults to `1` outside dev/test |
| `ENABLE_SWAGGER` | Optional | `false` *(omit or set `false`)* | No | Swagger `/api/docs` stays disabled in production unless explicitly `true` |
| `DATABASE_URL` | **Yes** | `postgresql://<user>:<password>@<prod-db-host>:5432/quickpick?sslmode=require` | **YES** | Use pooled URL (`?pgbouncer=true`) if behind PgBouncer; enforce SSL |
| `DIRECT_URL` *(if using PgBouncer)* | Conditional | `postgresql://<user>:<password>@<direct-db-host>:5432/quickpick?sslmode=require` | **YES** | Direct non-pooled connection for `prisma migrate deploy` |
| `JWT_SECRET` | **Yes** | `<48-byte random string via openssl rand -base64 48>` | **YES** | API refuses startup outside dev/test if missing, `< 32` chars, or default placeholder |
| `JWT_EXPIRES_IN` | Recommended | `24h` | No | Default `24h` in `AuthModule` |
| `CORS_ORIGINS` | **Yes** | `https://<web-domain>,https://<admin-alias-if-any>` | No | Comma-separated exact `https://` origins; startup fails on `*`, `http://`, or `localhost` |
| `GEMINI_API_KEY` | Recommended | `<Google AI Studio / Vertex Gemini server key>` | **YES** | **Strictly backend-only.** Search degrades to deterministic parser if missing |
| `GEMINI_MODEL` | Recommended | `gemini-3.5-flash-lite` | No | Active Gemini model |
| `GEMINI_TIMEOUT_MS` | Optional | `8000` | No | Clamped in code to `500–30000 ms` |
| `RATE_LIMIT_MAX` | Optional | `60` | No | Global max requests/window on `/api/ai/smart-search` |
| `RATE_LIMIT_AUTH_MAX` | Optional | `30` *(or tighter e.g. `15`)* | No | Stricter per-IP cap for `/api/auth/login`, `/api/auth/register`, and `verify-pickup` |
| `RATE_LIMIT_WINDOW_MS` | Optional | `60000` | No | Sliding window duration in ms (`>= 1000`) |

### Generating Strong Secrets (Run Locally in Encrypted Context — Do Not Commit)
```bash
# Strong JWT signing secret (64 chars base64)
openssl rand -base64 48
```

---

## 3. Web Frontend (`apps/web`) Environment Variables

| Variable | Required | Production Value Format | When Applied | Notes |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | **Yes** | `https://<your-api-domain>/api` | **Build-time** (`next build`) | Fallback in `apps/web/src/lib/env.ts` is `http://localhost:4000/api`; **must** be set cleanly before building |

> **Important:** Because `NEXT_PUBLIC_API_URL` is embedded into browser JavaScript bundles during `next build`, changing it in Vercel/Render requires triggering a **fresh production build**, not just restarting the server.

---

## 4. Mobile Apps (`apps/mobile` & `apps/merchant-mobile`) Environment Variables

| Variable | App(s) | Required | Production Value Format | When Applied | Notes |
| --- | --- | --- | --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | Both | **Yes** | `https://<your-api-domain>/api` | **Build-time** (EAS Metro bundle) | Must use `HTTPS` in production (iOS ATS & Android release builds block plain HTTP by default) |

> **Verification rule:** `apps/mobile/src/config/env.ts` and `apps/merchant-mobile/src/config/env.ts` only rewrite URLs matching `http(s)://localhost` or `127.0.0.1`. Any explicit `https://<your-api-domain>/api` is used verbatim across Android, iOS, and Web exports.

---

## 5. Forbidden Misconfigurations
1. **NEVER** set `NEXT_PUBLIC_GEMINI_API_KEY` or `EXPO_PUBLIC_GEMINI_API_KEY` — Gemini calls must flow solely through `POST /api/ai/smart-search`.
2. **NEVER** expose `DATABASE_URL` or `JWT_SECRET` in `apps/web`, `apps/mobile`, or `apps/merchant-mobile`.
3. **NEVER** reuse the local dev `JWT_SECRET`, `'local-dev-change-me'`, or the local development seed password in staging or production.
4. **NEVER** point production mobile or web builds at `http://localhost:4000/api` or unencrypted `http://` LAN IPs.
