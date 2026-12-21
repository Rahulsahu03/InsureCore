# Incident Simulation & Root Cause Analysis (Assessment 15)

## Scenario 1: Duplicate Settlement (Concurrent Claim Approval)
- **Reproduction**: Send two simultaneous `POST /api/v1/claims/:id/approve` requests for the same claim in `ASSESSMENT` status.
- **Root Cause (if unprotected)**: Read-then-write race condition allows both transactions to read `ASSESSMENT` and insert two `Settlement` rows.
- **Fix Implemented**: `apps/api/src/routes/claims.routes.ts` executes `SELECT ... FROM "Claim" WHERE id = $1 FOR UPDATE` inside `prisma.$transaction`, combined with `@unique` on `Settlement.claimId` and `Idempotency-Key` middleware.
- **Regression Test**: `tests/concurrency/claim-consistency.test.ts` sends `Promise.all` concurrent approvals and asserts `[200, 409]`.
- **Recovery & Prevention**: Inspect `AuditLog` (`CLAIM_APPROVED_ATOMIC`), verify single `Settlement` row per `claimId`, enforce `Idempotency-Key` at API gateway.

## Scenario 2: Incorrect Premium (Client-Side Price Tampering)
- **Reproduction**: Client submits a tampered premium value in quote creation payload.
- **Root Cause (if unprotected)**: Trusting frontend-calculated prices.
- **Fix Implemented**: `createQuoteSchema` omits any client-supplied price; `apps/api/src/routes/quotes.routes.ts` always computes premium server-side via FastAPI `Decimal` engine (`services/premium-analytics/app/engine.py`).
- **Regression Test**: `services/premium-analytics/tests/test_engine.py::test_premium_calculation_success`.

## Scenario 3: Missing Evidence / Incomplete Claim
- **Reproduction**: Policyholder submits a claim without required supporting documentation or outside policy effective dates.
- **Fix Implemented**: `POST /api/v1/claims` validates `policy.status === 'ACTIVE'` and `incidentDate` within `[effectiveDate, expiryDate]`. Completeness check (`POST /api/v1/claims/:id/completeness`) gates transition to `ASSIGNED`.
- **Regression Test**: `services/premium-analytics/tests/test_engine.py::test_claim_evaluation_exclusion_and_expiry`.

## Scenario 4: Unauthorized Document Access
- **Reproduction**: Policyholder A attempts `GET /api/v1/documents/:id/download` for Policyholder B's evidence.
- **Fix Implemented**: `apps/api/src/routes/documents.routes.ts` enforces server-side ownership checks and logs `UNAUTHORIZED_DOCUMENT_ACCESS_BLOCKED` to `AuditLog`, returning `403 FORBIDDEN`.
- **Regression Test**: `apps/api/src/routes/documents.routes.ts` authorization guard + `apps/api/src/__tests__/api.test.ts`.

## Scenario 5: Failed Claim Workflow / Invalid State Transition
- **Reproduction**: Attempt to approve a `SETTLED` claim or appeal an `APPROVED` claim.
- **Fix Implemented**: `ALLOWED_CLAIM_TRANSITIONS` in `packages/shared/src/index.ts` and `claims.routes.ts` reject invalid transitions with `400 INVALID_STATE_TRANSITION` or `409 CLAIM_ALREADY_APPROVED`.
- **Regression Test**: `packages/shared/src/__tests__/shared.test.ts`.
