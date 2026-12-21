# InsureCore Database Design

## Entity-Relationship Diagram

```mermaid
erDiagram
  User ||--o{ RefreshToken : has
  User }o--|| Role : assigned
  Role ||--o{ RolePermission : grants
  Customer ||--o{ Quote : requests
  Customer ||--o{ Policy : holds
  InsuranceProduct ||--o{ Coverage : offers
  InsuranceProduct ||--o{ Exclusion : defines
  Quote ||--o| QuoteCalculation : calculated_by
  Quote ||--o| Policy : converts_to
  Policy ||--o{ PolicyVersion : versioned_by
  Policy ||--o{ Endorsement : modified_by
  Policy ||--o{ Renewal : renewed_by
  Policy ||--o{ Claim : covers
  Claim ||--o{ ClaimEvidence : backed_by
  Claim ||--o{ ClaimAssessment : assessed_by
  Claim ||--o{ ClaimDecision : decided_by
  Claim ||--o{ Appeal : appealed_by
  Claim ||--o| Settlement : settles_via
  Settlement ||--o{ Payment : paid_by
  Payment ||--o{ PaymentEvent : logs
```

## Integrity & Concurrency Controls
1. **Integer Minor Units**: All monetary amounts (`*Minor`) are stored as integer cents to prevent IEEE-754 floating-point drift; actuarial factors use `Decimal(10, 4)`.
2. **Unique Settlement Constraint**: `Settlement.claimId` has a `@unique` constraint in PostgreSQL, making two settlements for one claim physically impossible.
3. **Pessimistic Row Locking**: Claim approvals and settlement payouts execute `SELECT ... FOR UPDATE` inside `prisma.$transaction`.
4. **Immutable Policy Versions**: Endorsements and renewals append a new `PolicyVersion` row (`versionNumber + 1`) rather than overwriting historical coverage.
