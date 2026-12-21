# InsureCore Production Deployment & Operations Guide

## Architecture Topology
- **Reverse Proxy**: Nginx (`deploy/nginx/insurecore.conf`) terminating TLS 1.2/1.3 with HSTS and security headers.
- **Private Network**: PostgreSQL, Redis, MinIO, and FastAPI run on an internal Docker network without public port exposure.
- **Health & Readiness**:
  - `GET /health` (API & FastAPI)
  - `GET /ready` (verifies PostgreSQL connectivity and Redis/fallback status)

## Encrypted Backup & Restore Drill
```bash
# Backup PostgreSQL (custom compressed format)
pg_dump -Fc "$DATABASE_URL" > insurecore_backup_$(date +%F).dump

# Optional GPG encryption at rest
gpg --symmetric --cipher-algo AES256 insurecore_backup_$(date +%F).dump

# Restore drill into verification database
pg_restore --clean --if-exists -d "$RESTORE_DATABASE_URL" insurecore_backup_$(date +%F).dump
```

## Manual Cloud VM Deployment Steps
1. Provision Ubuntu 24.04 VM with Docker Engine & Compose plugin.
2. Clone repository and create `.env` from `.env.example` with strong random secrets (`openssl rand -hex 32`).
3. Configure DNS `A` record and obtain TLS certificates via Certbot (`letsencrypt`).
4. Run `docker compose up -d --build` and execute `npx prisma db push` + `npx tsx prisma/seed/seed.ts` inside the API container.
