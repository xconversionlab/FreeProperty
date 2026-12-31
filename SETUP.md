# FreeProperty.in — Deployment & Integration Setup Guide

## Architecture
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Leaflet (OpenStreetMap), Recharts.
- **Backend**: Express + TypeScript (`server.ts`), Drizzle ORM, PDFKit (rental agreement PDFs), Multer (validated uploads), `@google/genai` (server-side Gemini property assistant).
- **Database**: Managed PostgreSQL via Drizzle (`src/db/schema.ts`). Portable Supabase RLS migration SQL is provided under `supabase/migrations/0001_initial_schema.sql`.
- **Auth**: Built-in Email/Password authentication (managed PostgreSQL + `scrypt` password hashing + SHA-256 hashed in-memory Bearer sessions) and Firebase Google Sign-In. Mobile OTP remains gracefully disabled until SMS gateway credentials are configured.

## Environment Variables (`.env`)
See `.env.example` for the full list. **No external API keys are required to run or preview the application.**
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`: Managed PostgreSQL connection parameters (auto-injected by the Cloud SQL runtime).
- `ADMIN_BOOTSTRAP_EMAIL` *(optional)*: Restricts automatic Super Admin promotion and first-run registration to a specific email. If unset, the one-time **Admin Setup** tab in Profile lets the first user register a Super Admin account and locks permanently afterwards.
- `GEMINI_API_KEY` *(optional)*: Server-side key for the AI Property Assistant.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` *(optional)*: Enables live Razorpay order creation, HMAC-SHA256 payment verification, and webhook reconciliation. Checkout stays gracefully disabled (records `awaiting_config`) until configured.
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION` *(optional)*: Enables outbound Meta WhatsApp Business Cloud API template dispatch.
- `OTP_PROVIDER_NAME`, `OTP_PROVIDER_API_KEY`, `OTP_PROVIDER_SENDER_ID` *(optional)*: Enables server-side SMS OTP delivery.

## Optional Supabase Export
1. Generate DDL from `src/db/schema.ts` via `npx drizzle-kit generate --config=src/db/drizzle.config.ts`.
2. Apply generated SQL followed by `supabase/migrations/0001_initial_schema.sql` in your Supabase SQL Editor.
3. No Supabase environment variables are required for the live managed PostgreSQL deployment. Configure Supabase Storage credentials only if migrating uploaded media off local disk later.

## Vercel / Node Hosting Notes
- Build command: `npm run build`
- Start command: `npm run start`
- Ensure `uploads/` is mapped to durable object storage (e.g., Supabase Storage / GCS / S3) in serverless or ephemeral container environments.

## Android Packaging (Capacitor)
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
npx cap open android
```
