# InsureCore Mandatory Assessments Matrix (01–15)

| # | Assessment | Implementation Location | Automated Tests | Status |
|---|---|---|---|---|
| 01 | Insurance frontend | `apps/web/src/app/` (Landing, Quote Wizard, 6 Role Dashboards) | `apps/web/src/__tests__/ui.test.tsx` | Implemented |
| 02 | Insurance backend APIs | `apps/api/src/routes/` (Auth, Products, Quotes, Policies, Claims, Settlements, Docs) | `apps/api/src/__tests__/api.test.ts` | Implemented |
| 03 | Insurance database | `prisma/schema.prisma`, `prisma/seed/seed.ts` | Schema + Unique/FK constraints | Implemented |
| 04 | Insurance access security | `apps/api/src/middleware/auth.ts`, `documents.routes.ts`, `logger.ts` | `apps/api/src/__tests__/api.test.ts` | Implemented |
| 05 | Python premium & eligibility engine | `services/premium-analytics/app/engine.py` | `services/premium-analytics/tests/test_engine.py` | Implemented |
| 06 | FastAPI claims analytics | `services/premium-analytics/app/analytics.py` | `test_claims_analytics_and_anomalies` | Implemented |
| 07 | Claims workflow engine | `apps/api/src/routes/claims.routes.ts`, `packages/shared/src/index.ts` | `shared.test.ts`, `claim-consistency.test.ts` | Implemented |
| 08 | Insurance integrations | `apps/api/src/lib/integrations.ts`, `admin.routes.ts` (webhook) | `api.test.ts` (HMAC signature tests) | Implemented (Sandbox) |
| 09 | Docker insurance stack | `docker-compose.yml`, 4 `Dockerfile`s | `docker compose` config | Implemented |
| 10 | Git change governance | `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS` | PR checklist & codeowners | Implemented |
| 11 | Insurance CI/CD | `.github/workflows/ci-cd.yml` | Lint, typecheck, unit, API, pytest, build | Implemented |
| 12 | Claims and policy testing | `tests/concurrency/`, `tests/e2e/`, `apps/api/src/__tests__/` | Vitest, Supertest, Pytest, Playwright | Implemented |
| 13 | Insurance API documentation | `docs/openapi.yaml`, `docs/InsureCore.postman_collection.json`, `docs/API_DOCUMENTATION.md` | Contract specs | Implemented |
| 14 | Insurance deployment | `deploy/nginx/insurecore.conf`, `docs/DEPLOYMENT.md` | TLS, private DB/storage, backup/restore | Implemented |
| 15 | Insurance incident simulation | `docs/INCIDENT_RCA.md` | Concurrency & security regression tests | Implemented |
