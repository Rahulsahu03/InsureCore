# Pull Request Checklist (InsureCore Governance)

## Summary
- Related Issue / Ticket: #
- Scope: [ ] Frontend  [ ] Backend API  [ ] Python Engine  [ ] Database Migration  [ ] DevOps

## Governance & Safety Checks
- [ ] **Rating/Eligibility Rules**: Any changes to `services/premium-analytics` or `RuleVersion` include updated Pytest cases and a new `versionTag`.
- [ ] **Database Migrations**: Schema changes in `prisma/schema.prisma` are backward-compatible and preserve historical `PolicyVersion` & `AuditLog` records.
- [ ] **Security & Authorization**: Server-side RBAC and record-level ownership checks verified; no secrets or sensitive fields logged.
- [ ] **Tests**: `npm run typecheck`, `npm run test:unit`, `npm run test:api`, and `pytest` pass locally.
