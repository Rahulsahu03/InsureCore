# InsureCore Testing Strategy

## Test Suites
1. **Shared & Domain Unit Tests (Vitest)**: `packages/shared/src/__tests__/shared.test.ts` — integer minor-unit money conversions and claim state machine transitions.
2. **Frontend Component Tests (Vitest + React Testing Library)**: `apps/web/src/__tests__/ui.test.tsx` — status badge rendering and KPI card components.
3. **Backend API & Security Tests (Vitest + Supertest)**: `apps/api/src/__tests__/api.test.ts` — health check, 401 auth enforcement, Zod validation, HMAC webhook signature validation, safe 404 envelope.
4. **Python Engine & Analytics Tests (Pytest + FastAPI TestClient)**: `services/premium-analytics/tests/test_engine.py` — Decimal premium calculation, eligibility rules, effective date validation, claim exclusions/expiry, analytics anomalies, 50-request benchmark.
5. **Concurrency Tests**: `tests/concurrency/claim-consistency.test.ts` — concurrent claim approvals verifying PostgreSQL `FOR UPDATE` locking.
6. **End-to-End Tests (Playwright)**: `tests/e2e/insurecore.spec.ts` — landing page and login demo-role flow.
