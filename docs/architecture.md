# Quick Pick — Project Architecture

> **Status:** MVP Implemented & Hardened (QP-02 through Security Hardening)
> **Project Root:** `.` (monorepo workspace root)
> **Architecture Style:** Monorepo (`apps/api`, `apps/web`, `apps/mobile`, `apps/merchant-mobile`) + NestJS Modular Monolith + PostgreSQL (Prisma)

---

## 1. Product Vision & Core Problem

**Quick Pick** is a local-shop pre-order and pickup platform built for neighborhood retail, bakeries, pharmacies, groceries, cafes, and specialty stores.

Instead of waiting in lines or calling shops to ask if an item is in stock, customers discover nearby shops using device geolocation, browse live shop inventory, place pre-orders for a chosen pickup window, and collect packed orders using a verifiable pickup code. Merchants manage catalog availability, incoming pre-orders, preparation states, and pickup handoffs across web and mobile. Administrators govern shop onboarding, merchant verification, platform health, and disputes.

---

## 2. Confirmed Technology Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Web Frontend** | Next.js 15 + TypeScript + Tailwind CSS | Unified web app with role-based areas for Customer, Merchant, and Admin |
| **Customer Mobile** | React Native + Expo Router + TypeScript (`apps/mobile`) | Dedicated customer discovery, Gemini Smart Search, checkout, and pickup pass app |
| **Merchant Mobile** | React Native + Expo Router + TypeScript (`apps/merchant-mobile`) | Dedicated partner order queue, 6-digit pickup verification, catalog CRUD, and store status app |
| **Backend API** | NestJS + TypeScript | Modular Monolith REST API, auth, RBAC, business rules, and Gemini orchestration |
| **Primary Database** | PostgreSQL (`17.x`) | Source of truth for users, shops, inventory, orders, pickup codes, and audit logs |
| **ORM** | Prisma | Type-safe schema management, migrations, and query layer |
| **AI Integration** | Google Gemini API (`@google/genai`) | Backend-only AI services (smart search intent, shop/item summaries, merchant catalog helpers) |
| **Location** | Device Geolocation API | Browser `navigator.geolocation` & `expo-location` for nearby shop discovery |
| **Version Control** | Git + GitHub | Source control, branching, and PR workflow |

### Architectural Constraints (MVP)
- **No Docker** in the initial MVP — run PostgreSQL, NestJS, Next.js, and Expo natively on the host machine.
- **Gemini API key stays strictly on the backend (`apps/api`)** — never exposed to `apps/web` or `apps/mobile`.
- **No fake or stubbed "completed" features** — every endpoint and screen shipped in the MVP must be backed by real persistence and real state transitions.

---

## 3. Monorepo Folder Structure

```text
QuickPick/
├── apps/
│   ├── api/                        # NestJS Modular Monolith backend
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # PostgreSQL schema
│   │   │   ├── migrations/         # Prisma migration history
│   │   │   └── seed.ts             # Deterministic local dev seed data
│   │   ├── src/
│   │   │   ├── main.ts             # Bootstrap, global pipes, CORS, Swagger/OpenAPI
│   │   │   ├── app.module.ts       # Root module wiring domain modules
│   │   │   ├── common/             # Guards, decorators, filters, interceptors, pipes
│   │   │   ├── config/             # Typed env validation & configuration
│   │   │   ├── database/           # PrismaService & lifecycle hooks
│   │   │   └── modules/
│   │   │       ├── auth/           # Registration, login, JWT/refresh, role guards, Demo OTP (dev)
│   │   │       ├── shops/          # Shop CRUD, geospatial discovery, operating hours
│   │   │       ├── catalog/        # Categories, products, stock status, pricing
│   │   │       ├── orders/         # Pre-order creation, state machine, pickup verification
│   │   │       ├── notifications/  # Customer/merchant notifications and activity logs
│   │   │       ├── support/        # Customer/merchant support tickets and admin triage
│   │   │       ├── admin/          # Shop approval, merchant verification, platform stats
│   │   │       ├── ai/             # Backend-only Gemini API integration
│   │   │       └── health/         # Readiness & DB connectivity endpoints
│   │   ├── test/
│   │   ├── .env.example
│   │   └── package.json
│   │
│   ├── web/                        # Next.js (App Router) + Tailwind CSS
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (public)/       # Landing page, login, register, shop discovery
│   │   │   │   ├── (customer)/     # Customer area: browse, cart, pre-orders, pickup pass
│   │   │   │   ├── merchant/       # Merchant dashboard: orders queue, catalog, shop settings
│   │   │   │   └── admin/          # Admin console: shop approvals, users, overview
│   │   │   ├── components/         # Shared UI primitives & role-specific components
│   │   │   ├── lib/                # API client, auth helpers, geolocation hook
│   │   │   └── types/              # Web-specific UI types
│   │   ├── .env.example
│   │   └── package.json
│   │
│   ├── mobile/                     # Customer Mobile App (React Native + Expo)
│   │   ├── app/                    # Expo Router customer tabs, shop detail, checkout, auth
│   │   ├── src/                    # ThemeProvider, MobileAppProvider, API client, SecureStore
│   │   ├── tests/                  # Playwright Expo Web E2E tests
│   │   ├── .env.example
│   │   └── package.json
│   │
│   └── merchant-mobile/            # Merchant Mobile App (React Native + Expo)
│       ├── app/                    # Protected merchant login + 5-tab partner dashboard
│       ├── src/                    # ThemeProvider, MerchantAppProvider, API client, SecureStore
│       ├── tests/                  # Playwright Expo Web E2E tests
│       ├── .env.example
│       └── package.json
│
├── packages/                       # Shared workspace packages
│   ├── shared-types/               # DTO interfaces, enums (OrderStatus, UserRole), API contracts
│   ├── validation/                 # Shared Zod/validation schemas & constants
│   └── config/                     # Shared TypeScript / ESLint / Prettier base configs
│
├── docs/                           # Architecture, API specs, MVP roadmap, ADRs
│   ├── architecture.md
│   └── roadmap-mvp.md
│
├── .gitignore
├── .env.example                    # Reference root env documentation
├── package.json                    # Monorepo workspace root (npm workspaces)
├── tsconfig.base.json              # Shared TypeScript compiler settings
└── README.md
```

---

## 4. Backend Architecture: NestJS Modular Monolith

A **Modular Monolith** provides clear domain boundaries inside a single deployable NestJS process—eliminating distributed-systems overhead during the MVP while keeping modules decoupled enough to extract into services later if scale demands it.

### Module Boundaries & Responsibilities

1. **`auth` & `users`**
   - Email/password authentication with hashed passwords (`bcrypt` or `argon2`).
   - JWT access tokens with role claims (`CUSTOMER`, `MERCHANT`, `ADMIN`).
   - Explicit `@Roles(...)` guard enforced on every protected route.
2. **`shops`**
   - Shop profile, address, coordinates (`latitude`, `longitude`), pickup instructions, and open/closed status.
   - Nearby shop query filtered by radius using Haversine distance calculation in PostgreSQL (upgradable to PostGIS if spatial indexing becomes a bottleneck).
   - Only `APPROVED` shops appear in public customer discovery.
3. **`catalog`**
   - Shop-scoped products with price (stored in integer minor units, e.g., paise/cents, to avoid floating-point rounding bugs), stock quantity/availability toggle, and category tags.
   - Merchant-only mutations verified against `shop.ownerId === currentUser.id`.
4. **`orders`**
   - Atomic pre-order creation inside a Prisma `$transaction`: validates shop approval, item availability, and computes totals server-side (never trusting client-submitted prices).
   - Generates a short, human-friendly **pickup verification code** (e.g., 6-character alphanumeric or 6-digit PIN) per order.
   - Strict order lifecycle state machine:
     `PENDING` -> `CONFIRMED` -> `PREPARING` -> `READY_FOR_PICKUP` -> `PICKED_UP`  
     (with valid cancellation transitions: `PENDING`/`CONFIRMED` -> `CANCELLED`, or merchant `REJECTED`).
5. **`admin`**
   - Lists pending shop applications, approves/suspends shops, and exposes basic operational metrics (total shops, orders by status).
6. **`ai`**
   - Encapsulates `@google/genai` SDK calls behind an internal NestJS service.
   - MVP-scoped capabilities (backend-only):
     - **Customer natural-language query parsing**: converts queries like *"fresh sourdough under 200 near me"* into structured filter parameters (`keyword`, `maxPrice`, `category`) used against PostgreSQL.
     - **Merchant product description helper**: generates clean item descriptions/tags from a short item name & category when creating catalog entries.
   - Graceful degradation: if `GEMINI_API_KEY` is missing or Gemini is rate-limited, search falls back cleanly to standard SQL text filtering without breaking core commerce flows.

---

## 5. Multi-App Role Architecture

### Web Application (`apps/web` — Next.js)
Single Next.js App Router codebase partitioned by route groups and protected by role-aware layouts/middleware:
- **Customer Area (`/`, `/shops/[id]`, `/orders`)**: Geolocation-based nearby shop discovery, shop menu/inventory, cart, pre-order checkout, and active pickup code view.
- **Merchant Area (`/merchant/*`)**: Shop setup/status, live incoming pre-order board (accept, mark preparing, mark ready, verify pickup code), and product catalog management.
- **Admin Area (`/admin/*`)**: Shop verification queue (approve/reject/suspend shops) and platform overview.

### Mobile Applications (`apps/mobile` & `apps/merchant-mobile` — Expo)
Two separate React Native + Expo Router apps in the monorepo sharing `@quickpick/shared-types` and `@quickpick/validation`:
- **Customer Mobile (`apps/mobile`)**: Search-first home, `expo-location` GPS discovery, `POST /api/ai/smart-search`, shop catalog & cart, pay-at-pickup checkout, 6-digit pickup pass, order history, and `expo-secure-store` JWT persistence.
- **Merchant Mobile (`apps/merchant-mobile`)**: Strict `MERCHANT`-role login guard, multi-shop switching, daily pay-at-pickup metrics, order transitions, 6-digit pickup verification, product/stock modal CRUD, and store open/closed control.

---

## 6. Core PostgreSQL Data Model (Prisma Blueprint)

The initial Prisma schema will model the following core entities:

```mermaid
erDiagram
    User ||--o{ Shop : "owns (Merchant)"
    User ||--o{ Order : "places (Customer)"
    Shop ||--o{ Product : "lists"
    Shop ||--o{ Order : "receives"
    Order ||--|{ OrderItem : "contains"
    Product ||--o{ OrderItem : "referenced by"

    User {
        string id PK
        string email UK
        string passwordHash
        string fullName
        enum role "CUSTOMER | MERCHANT | ADMIN"
        datetime createdAt
    }
    Shop {
        string id PK
        string ownerId FK
        string name
        string category
        string address
        float latitude
        float longitude
        enum status "PENDING_APPROVAL | APPROVED | SUSPENDED"
        boolean isOpen
        datetime createdAt
    }
    Product {
        string id PK
        string shopId FK
        string name
        string description
        int priceMinor
        string currency
        int stockCount
        boolean isAvailable
    }
    Order {
        string id PK
        string orderNumber UK
        string customerId FK
        string shopId FK
        enum status "PENDING | CONFIRMED | PREPARING | READY_FOR_PICKUP | PICKED_UP | CANCELLED | REJECTED"
        string pickupCode
        datetime pickupWindowStart
        datetime pickupWindowEnd
        int totalMinor
        datetime createdAt
    }
    OrderItem {
        string id PK
        string orderId FK
        string productId FK
        string productNameSnapshot
        int unitPriceMinor
        int quantity
    }
```

> **Design Note:** `OrderItem` stores `productNameSnapshot` and `unitPriceMinor` at order creation time so historical receipts remain accurate even if the merchant later updates product prices or names.

---

## 7. Security & Environment Variable Strategy

1. **Secrets Isolation**:
   - `apps/api/.env` holds `DATABASE_URL`, `JWT_SECRET`, and `GEMINI_API_KEY`.
   - `apps/web/.env.local` and `apps/mobile/.env` only hold public configuration (e.g., `NEXT_PUBLIC_API_URL`, `EXPO_PUBLIC_API_URL`).
   - `.env` files are gitignored; only `.env.example` templates are committed.
2. **Server-Side Authority**:
   - Order totals, inventory deductions, role checks, and shop ownership checks are always enforced in NestJS.
   - `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` prevents mass-assignment attacks.
3. **CORS & Transport**:
   - NestJS CORS restricts origins to configured web and Expo dev/production origins.

---

## 8. Future Evolution Roadmap (Post-MVP — Not Installed Now)

To keep the MVP fast, lean, and reliable, the following technologies are **planned architecturally** but **not added as dependencies now**:

| Future Technology | Planned Purpose | Integration Seam in Current Architecture |
| :--- | :--- | :--- |
| **Redis** | Rate limiting, short-lived pickup OTP caching, pub/sub for real-time order notifications (SSE/WebSockets), and nearby-shop query caching | Abstracted behind NestJS cache/event interfaces inside `orders` and `shops` |
| **MongoDB** | Flexible unstructured data: rich shop catalog attributes (e.g., pharmacy/grocery metadata), customer search telemetry, and AI conversation/recommendation logs | Isolated behind repository interfaces in `ai` and `catalog` metadata extensions |
| **LangGraph** | Multi-step agentic workflows (e.g., automated multi-shop basket optimization, merchant restock forecasting, and intelligent order substitution) | Encapsulated inside `apps/api/src/modules/ai` without changing client contracts |
