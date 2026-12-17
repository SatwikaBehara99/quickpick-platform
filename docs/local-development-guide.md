# Quick Pick — Local Development & Run Guide

Follow this step-by-step guide to start every Quick Pick service locally in the Antigravity Integrated Terminal on Windows (`cmd` or PowerShell).

---

## 1. Open the Project Root

1. Open the workspace root in Antigravity:
   `C:\Projects\QuickPick`
2. Open the Integrated Terminal (**Terminal → New Terminal**) and verify you are in `C:\Projects\QuickPick`.
3. On Windows PowerShell, use `npm.cmd` (for example `npm.cmd run dev:api`) so PowerShell does not block `npm.ps1` script execution policies.

---

## 2. How Many Terminals Do You Need?

Run each long-running service in its own Integrated Terminal tab so logs stay clean and you can stop each server independently:

- **Terminal 1 (Required)**: NestJS Backend API (`http://localhost:4000`)
- **Terminal 2 (Customer Web)**: Customer Website (`http://localhost:3000`)
- **Terminal 3 (Merchant Web)**: Merchant Portal (`http://localhost:3001`)
- **Terminal 4 (Admin Web)**: Admin Governance Console (`http://localhost:3002`)
- **Terminal 5 (Optional — Database UI)**: Prisma Studio (`http://localhost:5555`)
- **Terminal 6 / 7 (Optional — Mobile)**: Customer Expo App & Merchant Expo App

All web portals and the API run simultaneously without port conflicts because each portal uses its own Next.js build directory (`.next-customer`, `.next-merchant`, `.next-admin`) via `scripts/dev-portal.mjs`.

---

## 3. Environment Configuration (Before First Run)

Never commit `.env` or `.env.local` files or share credentials.

1. **Backend API (`apps/api/.env`)** — copy from `apps/api/.env.example`:
   - `PORT=4000`
   - `NODE_ENV=development`
   - `CORS_ORIGINS=http://localhost:3000,http://localhost:3001,http://localhost:3002,http://127.0.0.1:3000,http://127.0.0.1:3001,http://127.0.0.1:3002,http://localhost:8081`
   - `ENABLE_SWAGGER=true`
   - `DATABASE_URL="postgresql://postgres:<YOUR_POSTGRES_PASSWORD>@localhost:5432/quickpick?schema=public"`
   - `JWT_SECRET="<YOUR_LOCAL_SECRET>"`
   - `GEMINI_API_KEY="<OPTIONAL_BACKEND_ONLY_GEMINI_KEY>"` (optional; deterministic fallback search works without it)
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
2. **Web Portals (`apps/web/.env.local`)** — copy from `apps/web/.env.example`:
   - `NEXT_PUBLIC_API_URL=http://localhost:4000/api`
3. **Customer Mobile (`apps/mobile/.env`) & Merchant Mobile (`apps/merchant-mobile/.env`)** — optional overrides based on `.env.example`:
   - `EXPO_PUBLIC_API_URL=http://localhost:4000/api` (leave as localhost for same-machine Expo Web/auto-detected Expo Go, or set to `http://<YOUR_LAN_IP>:4000/api` for physical phones if needed).

Ensure PostgreSQL is running locally on `localhost:5432` with the `quickpick` database created and migrations applied:

```powershell
npm.cmd --workspace=apps/api exec -- prisma migrate deploy
```

---

## 4. Exact Commands to Start Each Service

Run all commands below from `C:\Projects\QuickPick`.

### Backend & Web Services

| Service | Terminal Command | Browser URL |
| --- | --- | --- |
| **NestJS API** | `npm.cmd run dev:api` | `http://localhost:4000/api/health` |
| **Swagger API Docs** | *(served by NestJS API)* | `http://localhost:4000/api/docs` |
| **Customer Website** | `npm.cmd run dev:web` | `http://localhost:3000` |
| **Merchant Website** | `npm.cmd run dev:merchant` | `http://localhost:3001` |
| **Admin Dashboard** | `npm.cmd run dev:admin` | `http://localhost:3002` |
| **Prisma Studio** | `npm.cmd --workspace=apps/api run prisma:studio` | `http://localhost:5555` |

> **Tip**: Start **NestJS API (`dev:api`)** first and wait until you see `Application is running on: http://localhost:4000` (or open `http://localhost:4000/api/health` in your browser) before testing the web/mobile apps.

### Mobile Apps (React Native + Expo)

| Mobile App | Default Metro Start | Launch on Android Emulator | Expo Web |
| --- | --- | --- | --- |
| **Customer Mobile (`apps/mobile`)** | `npm.cmd run dev:mobile` | `npm.cmd --workspace=apps/mobile run android` | `npm.cmd --workspace=apps/mobile run web` |
| **Merchant Mobile (`apps/merchant-mobile`)** | `npm.cmd --workspace=apps/merchant-mobile run start` | `npm.cmd --workspace=apps/merchant-mobile run android` | `npm.cmd --workspace=apps/merchant-mobile run web` |

> **Running both mobile apps simultaneously**: Expo Metro defaults to port `8081`. To run both at once, keep Customer Mobile on `8081` and start Merchant Mobile on port `8082`:
> ```powershell
> npm.cmd --workspace=apps/merchant-mobile run start -- --port 8082
> ```

---

## 5. How to Open and Test on Android

### Option A: Physical Android Phone with Expo Go (Recommended for Quick Testing)

1. Install **Expo Go** from Google Play Store on your Android phone.
2. Connect your phone and Windows PC to the **same Wi-Fi network**.
3. Verify the NestJS API is running on `http://localhost:4000` (it listens on `0.0.0.0:4000` or machine network interface; see troubleshooting if blocked by Windows Firewall).
4. Start the Expo app (e.g. `npm.cmd run dev:mobile`) and scan the QR code shown in the terminal using Expo Go.
5. Both `apps/mobile/src/config/env.ts` and `apps/merchant-mobile/src/config/env.ts` automatically inspect Expo's `hostUri` LAN IP on physical devices when `EXPO_PUBLIC_API_URL` uses `localhost`.
6. **If the phone still cannot reach the API**, find your Windows machine LAN IP manually:
   ```powershell
   ipconfig
   ```
   Look under **Wireless LAN adapter Wi-Fi → IPv4 Address** (for example `192.168.1.25`), then set:
   ```env
   EXPO_PUBLIC_API_URL=http://192.168.1.25:4000/api
   ```
   in `apps/mobile/.env` and `apps/merchant-mobile/.env`, and restart Expo with cache cleared (`npx expo start -c`).

### Option B: Android Emulator (Windows)

1. **Prerequisites**: Install **Android Studio**, install an **Android SDK Platform** & **Android Emulator** via SDK Manager, create a Virtual Device (AVD) in Device Manager, and ensure `adb` (`platform-tools`) is on your `PATH` (test with `adb devices`).
2. Start the AVD emulator from Android Studio.
3. Run:
   - Customer App: `npm.cmd --workspace=apps/mobile run android`
   - Merchant App: `npm.cmd --workspace=apps/merchant-mobile run android`
4. Notice that on Android Emulator, `resolveApiBaseUrl` automatically maps `localhost:4000` to `10.0.2.2:4000` (Android emulator host loopback).

---

## 6. How to Stop Running Servers Safely

1. Click inside the terminal tab running the service.
2. Press **`Ctrl + C`**.
3. If Windows asks `Terminate batch job (Y/N)?`, type **`Y`** and press **`Enter`**.
4. Do **not** force-close while a Prisma migration is actively running.

---

## 7. Port Summary

| Port | Service |
| --- | --- |
| `5432` | PostgreSQL (`quickpick` database) |
| `4000` | NestJS Backend API (`/api`, `/api/health`, `/api/docs`) |
| `3000` | Customer Website (`PORTAL_MODE=customer`) |
| `3001` | Merchant Website (`PORTAL_MODE=merchant`) |
| `3002` | Admin Dashboard (`PORTAL_MODE=admin`) |
| `5555` | Prisma Studio |
| `8081` / `8082` | Expo Metro Bundler (Customer / Merchant Mobile) |

---

## 8. Common Errors & Simple Solutions

- **Port already in use (`EADDRINUSE`)**: Another terminal already has that portal/API running. Switch to that terminal and stop it with `Ctrl + C`, or inspect the PID with `netstat -ano | findstr :4000` before stopping it.
- **`Can't reach database server at localhost:5432` (`P1001`)**: Start the Windows PostgreSQL service (`services.msc` → `postgresql-x64-*` → Start), verify `DATABASE_URL` in `apps/api/.env`, and check `http://localhost:4000/api/health`.
- **`EPERM: operation not permitted, rename ... query_engine-windows.dll.node` during `prisma generate`**: Stop the running `dev:api` server first with `Ctrl + C`, run `npm.cmd run prisma:generate`, then start `dev:api` again.
- **Wrong portal shows up or CSS/chunks fail in browser**: Ensure each web portal uses its own script (`dev:web`, `dev:merchant`, `dev:admin`) and wait a few seconds for Next.js initial compilation on the first request. If needed after pulling major changes, stop all web servers, remove `apps/web/.next*` caches, and restart.
- **Mobile phone cannot connect (`Network request failed`)**:
  1. Ensure your PC and Android phone are on the **exact same Wi-Fi** (not mobile data / guest isolation).
  2. Allow inbound TCP ports `4000` and `8081` (or Node.js) on Private networks in Windows Defender Firewall.
  3. Set `EXPO_PUBLIC_API_URL=http://<YOUR_IPV4>:4000/api` and restart Expo (`--clear`).
- **`npm.ps1 cannot be loaded because running scripts is disabled`**: Use `npm.cmd` instead of `npm` in PowerShell.
