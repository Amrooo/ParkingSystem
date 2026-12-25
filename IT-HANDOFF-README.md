# SAAED Smart Parking Ecosystem — IT Department Handoff Guide

Production-ready React 19 + TypeScript + Express + Capacitor (iOS / Android) ecosystem.  
**Default Timezone:** `Asia/Dubai` (UAE Time) · **Languages:** English + Arabic RTL

---

## 1. Portals & Entry Routes
| Portal | Route | Primary Users |
|---|---|---|
| **Admin & Operations Center** | `/` | `admin`, `ops`, `owner` |
| **Field Inspector App** | `/field` | `inspector` (tablets & mobile) |
| **Towing Manager Portal** | `/towing` | `towing_manager` |
| **Customer App** | `/customer` (alias: `/driver`) | Public motorists & tourists |
| **OpenAPI 3.1 Spec** | `/api/openapi.json` | Partner & IT integration teams |

---

## 2. Quick Local Run
```bash
npm install
cp .env.example .env        # fill real credentials securely (never commit .env)
TZ=Asia/Dubai npm run dev   # HTTP :3000 · HTTPS :3443 (camera/GPS/push)
```

## 3. Production Build Check
```bash
npm run lint    # TypeScript check (tsc --noEmit)
npm run build   # Production Vite bundle -> dist/
```

---

## 4. Mobile App Packaging (iOS & Android via Capacitor)
```bash
npm run build
npx cap sync                # syncs dist/ into android/ & ios/
npx cap open ios            # opens Xcode (requires macOS + signing cert)
npx cap open android        # opens Android Studio (build APK / AAB)
```
**Mobile Checklist for IT:**
- Point `VITE_API_BASE_URL` to your production HTTPS API origin before running `npm run build && npx cap sync`.
- Ensure iOS `Info.plist` & Android `AndroidManifest.xml` retain Camera, Location (`WhenInUse`), and Push Notification permissions.
- Configure APNs (iOS) / FCM (Android) + production VAPID keys for background push notifications.

---

## 5. Required Environment Variables (Names Only — Zero Values)
Configure via Secret Manager / CI environment variables (never commit plaintext values):
- **Core Auth & Server:** `SESSION_SECRET`, `SAAED_AUTH_PASSWORD`, `HTTPS_PORT`, `VITE_API_BASE_URL`
- **ANPR & RMS:** `ANPR_ENGINE_URL`, `ANPR_ENGINE_TOKEN`, `PROVIDER_API_KEY`, `RMS_AMQP_URL`, `RMS_CHANNEL_TOKEN`, `RMS_EXCHANGE`, `RMS_ROUTING_KEY`
- **Object Storage:** `RMS_S3_ENDPOINT`, `RMS_S3_REGION`, `RMS_S3_BUCKET`, `RMS_S3_ACCESS_KEY_ID`, `RMS_S3_SECRET_ACCESS_KEY`
- **Partner Integration Adapters (configured via Platform & API tab):**
  - `SALIK_API_URL`, `SALIK_CLIENT_ID`
  - `DARB_API_URL`, `DARB_API_KEY`
  - `TAMM_API_URL`, `TAMM_CLIENT_SECRET`
  - `DUBAINOW_API_URL`, `DUBAINOW_API_KEY`
  - `UAEPASS_CLIENT_ID`, `UAEPASS_CLIENT_SECRET`
  - `POLICE_FINES_URL`, `POLICE_FINES_TOKEN`
  - `EV_OCPP_URL`, `EV_API_KEY`
  - `MALL_VALIDATION_KEY`
  - `GATE_CONTROLLER_URL`, `GATE_API_TOKEN`
  - `PSP_SECRET_KEY`, `PSP_WEBHOOK_SECRET`
  - `WHATSAPP_API_TOKEN`, `SMS_PROVIDER_KEY`
  - `GOOGLE_MAPS_API_KEY`

---

## 6. Modular Backend Services (`src/server/`)
| File | Responsibility |
|---|---|
| `src/server/motoristParityService.ts` | Free-Flow AutoPay, 5% UAE VAT invoices, 48h Pay-Later, 30-day scheduling + `.ics`, SMS/WhatsApp/QR, configurable fine discounts, UAE PASS/tourist/family |
| `src/server/smartOpsService.ts` | Occupancy +30/60/120m forecasts, risk heatmap, ANPR review queue, 0-token SaaedAI Ops Copilot, pricing simulator, CSV export |
| `src/server/coverageControlService.ts` | 100% verified coverage engine, 3-shift / 2-days-off smart roster & auto-alerted tasks, route optimizer, multi-storey hierarchy |
| `src/server/operationsSuiteService.ts` | Reserved parkings (shops/gov/mosque imams), public feedback/complaints, GIS heatmaps, fleet handover & safety checklists |
| `src/server/enterprisePlatformService.ts` | Partner entities, 12 integration adapters, hashed API keys (SHA-256), webhooks, OpenAPI 3.1, UAE PDPL, offline sync |
| `src/server/towingService.ts` | 6-stage towing workflow, ratings, pickup/dropoff |
| `src/server/assetsLifecycleService.ts` | Parking assets lifecycle, Excel/CSV bulk import |
| `src/server/patrolAnprService.ts` | Mobile ANPR patrol camera ingestion & passes |

---

## 7. Security Recommendations Before Production Go-Live
1. Rotate any exposed email passwords, patrol API keys, and VAPID keys from repo history.
2. Migrate JSON persistence (`data/*.json`) to **PostgreSQL** with automated backups & migrations.
3. Enable MFA for `admin`/`ops`/`towing_manager`, TLS termination, rate limiting, and CI secret scanning (`gitleaks`).
4. Review UAE PDPL retention schedules (`GET /api/driver/privacy/policy`).
