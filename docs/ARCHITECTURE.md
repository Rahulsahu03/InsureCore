# InsureCore System Architecture

## 1. High-Level Architecture Diagram

```mermaid
flowchart LR
  User["Browser / 6 Role Portals"] -->|"HTTPS / Cookies"| Web["Next.js 15 App Router (apps/web)"]
  Web -->|"REST /api/v1 + JWT"| Api["Express.js API (apps/api)"]
  Api -->|"Prisma ORM + FOR UPDATE"| Pg["PostgreSQL 16 (System of Record)"]
  Api -->|"x-internal-api-key + Timeout"| Py["FastAPI Engine (services/premium-analytics)"]
  Api -->|"BullMQ Job"| Redis["Redis 7"]
  Redis --> Worker["Document Worker (apps/worker)"]
  Api -->|"Private Stream"| Storage["Private Object Storage / MinIO"]
```

## 2. Service Boundaries & Data Ownership
- **Next.js (`apps/web`)**: UI/UX rendering, TanStack Query state, Zod client validation. Never authoritative for pricing or RBAC.
- **Express (`apps/api`)**: Primary business API, JWT + HTTP-only cookie auth, RBAC, record-level authorization, transactional state machines, audit logging, and webhook verification.
- **FastAPI (`services/premium-analytics`)**: Stateless `Decimal` actuarial rating, eligibility evaluation, and advisory claims analytics. Never mutates PostgreSQL directly.
- **PostgreSQL (`prisma/schema.prisma`)**: Single source of truth for users, policies, immutable versions, claims, settlements, payments, and audit logs.

## 3. Claims Workflow Diagram

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> SUBMITTED
  SUBMITTED --> COMPLETENESS_CHECK
  SUBMITTED --> REJECTED
  COMPLETENESS_CHECK --> ASSIGNED
  COMPLETENESS_CHECK --> REJECTED
  ASSIGNED --> UNDER_REVIEW
  UNDER_REVIEW --> ASSESSMENT
  UNDER_REVIEW --> REJECTED
  ASSESSMENT --> SETTLEMENT_PENDING: Atomic FOR UPDATE Approval
  ASSESSMENT --> REJECTED
  REJECTED --> APPEALED
  APPEALED --> UNDER_REVIEW: Overturned
  SETTLEMENT_PENDING --> SETTLED: Idempotent Payout
```

## 4. Policy Issuance Sequence Diagram

```mermaid
sequenceDiagram
  participant U as Policyholder/Agent
  participant API as Express API
  participant PY as FastAPI Engine
  participant UW as Underwriter
  participant DB as PostgreSQL

  U->>API: POST /api/v1/quotes
  API->>PY: POST /api/v1/premium/calculate
  PY-->>API: Decimal Breakdown + Eligibility
  API->>DB: Insert Quote + QuoteCalculation
  UW->>API: POST /api/v1/quotes/:id/review (APPROVED)
  U->>API: POST /api/v1/quotes/:id/accept
  API->>DB: Tx: Quote=ACCEPTED + Policy + PolicyVersion(v1) + AuditLog
```
