# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Peanut is a full-stack dog identification and lost dog reporting platform. Monorepo with a **NestJS backend** (`backend/`), a **React Native/Expo mobile app** (`mobile/`) and **TrufaNet**, the in-house nose-print biometric model (`ml/`, Python/PyTorch).

## Commands

### Backend (run from backend/)
```bash
npm run start:dev          # Dev server (ts-node-dev, port 3001)
npm run build              # Compile TypeScript → dist/
npm start                  # Production server
npm run db:generate        # Create a migration from changes in src/db/schema.ts
npm run db:migrate         # Apply pending migrations (drizzle/)
npm run db:seed            # Load breed and color catalogs
npm run noseprints:reembed # Re-embed nose prints after a TrufaNet model change
npm run smoke              # API smoke test — test databases only, it creates data
```

### ML (run from ml/)
```bash
.venv/bin/python train.py --config configs/trufanet_r18.yaml   # Train TrufaNet (MPS/CUDA/CPU)
.venv/bin/uvicorn serve:app --host 127.0.0.1 --port 8000       # Inference API (/health, /embed)
```

### Mobile (run from mobile/)
```bash
npm start                  # Start Expo dev server
npm run ios                # Run on iOS simulator
npm run android            # Run on Android emulator
npm run lint               # Lint
```

## Architecture

### Backend (NestJS 11 + Drizzle ORM + PostgreSQL)
- **Entry point:** `backend/src/main.ts` — global validation pipe with whitelist + transform enabled
- **Auth:** Global `JwtAuthGuard` on all routes; use `@Public()` decorator to opt out
- **Modules:** Feature-based (`users/`, `dogs/`, `lost-reports/`, `sightings/`, `scan-events/`, `biometrics/`, `notifications/`, `mail/`), plus `db/` and `queue/`
- **Biometrics:** `biometrics/` calls the TrufaNet service (`TRUFANET_URL`) to embed nose photos, stores them in `NosePrint` (pgvector `vector(512)`) and matches by cosine similarity. `POST /dogs/:id/nose-prints` enrolls; `POST /scan-events` with `mode: NOSE` identifies. Only embeddings with the same `modelVersion` are compared; an untrained (baseline) model never yields `MATCHED`
- **Database:** Drizzle ORM over `pg`. Schema at `backend/src/db/schema.ts`, relations at `src/db/relations.ts`; inject the client with `@InjectDb() db: Database`. Tables and columns keep their original quoted names (`"User"`, `"createdAt"`). Relation names (`owner`, `lastSeenLocation`, `candidateDog`…) are part of the JSON responses — do not rename them
- **Geo:** PostGIS (installed in the `extensions` schema). Radius queries go through `src/db/geo.ts` (`withinMeters`, `distanceKm`), which must use the same point expression as the GiST indexes (`GEO_POINT_SQL` in the schema)
- **Jobs:** `queue/` wraps pg-boss (schema `pgboss`, created on first start). Notifications and push sends are jobs with retries; enqueue inside the business transaction with `queue.enqueue(name, data, tx)`. Job names and payloads live in `src/queue/jobs.ts`
- **Validation:** class-validator DTOs in each module's `dto/` folder
- **i18n:** `backend/src/i18n/messages.ts` with EN/ES translations for error messages
- **Password hashing:** bcrypt (10 rounds)
- **Email:** Nodemailer via `MailService` for password recovery

### Mobile (Expo 58 + React Native 0.88)
- **Routing:** Expo Router file-based routing in `mobile/app/`. Groups: `(auth)` for login/signup, `(tabs)` for main app
- **State:** Zustand stores in `mobile/src/store/` — `auth.ts` (persisted to AsyncStorage), `dogs.ts`, `preferences.ts`
- **Data fetching:** React Query (`@tanstack/react-query`)
- **HTTP client:** `mobile/src/api/http.ts` — custom fetch wrapper with Bearer auth and automatic 401 token refresh
- **Forms:** Formik + Yup validation
- **UI:** React Native Paper (Material Design 3) with custom theme in `mobile/src/theme/`
- **Path alias:** `@/*` maps to `mobile/src/*`
- **i18n:** `mobile/src/i18n.ts` with ES/EN translations

## Environment Variables

Required in `backend/.env`:
- `DATABASE_URL`, `DIRECT_URL` — PostgreSQL connection strings (Supabase)
- `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- `TRUFANET_URL` (default `http://127.0.0.1:8000`); optional `TRUFANET_API_KEY`, `TRUFANET_MATCH_THRESHOLD`, `IMAGE_ALLOWED_HOSTS`

Migrations live in `backend/drizzle/` and are applied with `npm run db:migrate` (uses `DIRECT_URL`). `0000_baseline.sql` is a no-op on databases that already have the schema. Requires Node >= 22.12 (pg-boss is ESM-only).

Mobile uses `EXPO_PUBLIC_API_URL` for API base URL, plus `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` for photo uploads (Supabase Storage).
