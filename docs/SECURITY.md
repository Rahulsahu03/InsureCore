# InsureCore Security Architecture

- **Authentication**: `bcryptjs` password hashing, short-lived JWT access tokens (`15m`), rotating HTTP-only refresh tokens (`7d`) stored as SHA-256 hashes in PostgreSQL `RefreshToken` with revocation support.
- **RBAC & Record-Level Authorization**:
  - `POLICYHOLDER`: Restricted to own customer, quotes, policies, claims, and uploaded documents.
  - `AGENT`: Restricted to assigned customers (`assignedAgentId`).
  - `UNDERWRITER`: Reviews quotes, risk, and endorsements; cannot execute payouts.
  - `CLAIMS_OFFICER`: Accesses assigned/new claims; performs atomic approval.
  - `FINANCE_OFFICER`: Executes idempotent payouts and payment reconciliation.
  - `ADMIN`: Governance, user management, products, rules, and audit logs.
- **HTTP Hardening**: `helmet`, `cors` with credentials, `express-rate-limit` (300 req/min), origin CSRF check, and `maskSensitive` log redaction.
- **Document Security**: Private storage (`storage/local-objects`), MIME/size validation (`PDF`, `PNG`, `JPG`, 5MB max), zero public URLs, server-side authorization on `/documents/:id/download`.
