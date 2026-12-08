# Quick Pick (`quickpick-platform`)

**QuickPick — AI-powered local business pre-order and pickup platform**

**Quick Pick** is a local-shop pre-order and pickup platform designed for neighborhood commerce. Customers discover nearby shops via device geolocation, browse live item availability, place pre-orders for pickup, and collect packed orders using a verifiable pickup code. Merchants manage inventory and order handoffs across web and mobile, while administrators oversee shop verification and platform operations.

> **Current Project Stage:** Initial architecture, documentation, and MVP planning complete. Application scaffolding begins upon architecture approval.

---

## Applications

1. **Customer Website** (`apps/web`) — Nearby shop discovery, AI-assisted search, catalog browsing, pre-order checkout, and pickup pass.
2. **Customer Mobile App** (`apps/mobile`) — Geolocation-powered discovery, ordering, and mobile pickup code display.
3. **Merchant Website** (`apps/web/merchant`) — Order fulfillment board, pickup code verification, and catalog management.
4. **Merchant Mobile App** (`apps/mobile`) — On-the-floor live order queue, quick status updates, and stock availability toggles.
5. **Admin Website** (`apps/web/admin`) — Merchant/shop approval workflow, moderation, and platform overview.

---

## Confirmed Technology Stack

- **Web:** Next.js + TypeScript + Tailwind CSS
- **Mobile:** React Native + Expo + TypeScript
- **Backend:** NestJS + TypeScript (Modular Monolith)
- **Database:** PostgreSQL (`17.x`, running locally without Docker for MVP)
- **ORM:** Prisma
- **AI:** Google Gemini API (`@google/genai`, strictly backend-only)
- **Location:** Device Geolocation API (`navigator.geolocation` on Web, `expo-location` on Mobile)
- **Version Control:** Git + GitHub

### Planned Future Technologies (Post-MVP)
- **Redis** (caching, rate limiting, real-time order pub/sub)
- **MongoDB** (flexible catalog metadata, search telemetry, AI interaction logs)
- **LangGraph** (multi-step agentic commerce & merchant operations workflows)

---

## Monorepo Structure

```text
QuickPick/
├── apps/
│   ├── api/            # NestJS Modular Monolith + Prisma + Gemini AI
│   ├── web/            # Next.js (Customer, Merchant, Admin areas)
│   └── mobile/         # React Native + Expo (Customer & Merchant modes)
├── packages/
│   ├── shared-types/   # Shared TypeScript DTOs, enums, and API contracts
│   ├── validation/     # Shared validation schemas & domain constants
│   └── config/         # Shared tsconfig / lint / formatting bases
├── docs/
│   ├── architecture.md # System architecture, module boundaries, schema blueprint
│   └── roadmap-mvp.md  # 2–3 day MVP execution roadmap
└── README.md
```

---

## Documentation

- [Project Architecture](docs/architecture.md)
- [2–3 Day MVP Roadmap](docs/roadmap-mvp.md)

---

## Environment & Security Rules

- **No secrets in client apps:** `GEMINI_API_KEY`, `DATABASE_URL`, and `JWT_SECRET` live strictly in `apps/api/.env` (never in `apps/web` or `apps/mobile`).
- **No Docker in MVP:** Services run natively against local PostgreSQL.
- **Commit `.env.example` only:** Real `.env` files are excluded via `.gitignore`.

---

## Local Prerequisites & Setup (Windows)

### Verified Local Tooling
- **Node.js:** `v24.21.0`
- **npm:** `11.19.0` (Note: if PowerShell blocks `npm.ps1` due to execution policy, use `npm.cmd` / `npx.cmd` or enable `RemoteSigned` for the current user)
- **Git:** `2.55.0`
- **PostgreSQL:** `17.11` (installed at `C:\Program Files\PostgreSQL\17`)

### Database Creation (Once PostgreSQL Service is Running)
```powershell
# Add PostgreSQL bin to PATH or invoke psql directly:
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -c "CREATE DATABASE quickpick_dev;"
```

### Planned Workspace Setup Commands (After Application Generation)
```powershell
# 1. Initialize Git repository
git init

# 2. Install workspace dependencies
npm.cmd install

# 3. Configure backend environment
copy apps\api\.env.example apps\api\.env
# Fill in DATABASE_URL, JWT_SECRET, and GEMINI_API_KEY in apps\api\.env

# 4. Run Prisma migrations & seed local data
npm.cmd --workspace=apps/api run prisma:migrate
npm.cmd --workspace=apps/api run prisma:seed

# 5. Start development servers
npm.cmd --workspace=apps/api run start:dev
npm.cmd --workspace=apps/web run dev
npm.cmd --workspace=apps/mobile run start
```
