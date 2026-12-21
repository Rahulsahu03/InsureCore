# InsureCore — Digital Insurance Policy, Underwriting & Claims Management Platform

InsureCore is an enterprise-grade, full-stack insurance management platform built with Next.js App Router, Express.js (TypeScript), Python FastAPI (`Decimal` rating & analytics engine), PostgreSQL + Prisma ORM, Redis/BullMQ, and Docker.

> **Synthetic & Sandbox Notice**: All customers, policies, claims, payouts, KYC checks, and notifications use synthetic data and sandbox providers. No real payments, medical records, or identity documents are processed.

## Quick Start (Local Development)

### Prerequisites
- Node.js 22+
- Python 3.11+
- PostgreSQL 16+ (or Docker Compose)
- Redis 7+ (optional locally; API includes a DB-backed fallback if Redis is offline)

### 1. Environment & Dependencies
```bash
cp .env.example .env
npm install
pip install -r services/premium-analytics/requirements.txt
```

### 2. Database Migration & Synthetic Seed
```bash
npx prisma generate --schema=prisma/schema.prisma
npx prisma db push --schema=prisma/schema.prisma
npx tsx prisma/seed/seed.ts
```

### 3. Start Services
```bash
# Terminal 1: Python FastAPI Premium & Analytics Engine (port 8000)
cd services/premium-analytics && uvicorn app.main:app --reload --port 8000

# Terminal 2: Express REST API (port 4000)
npm run dev:api

# Terminal 3: BullMQ Document Worker (requires Redis)
npm run dev:worker

# Terminal 4: Next.js Frontend (port 3000)
npm run dev:web
```

### 4. Docker Compose Full Stack
```bash
docker compose up --build
```

## Synthetic Demo Accounts (`InsureCore123!`)
| Role | Email |
|---|---|
| Policyholder | `policyholder@insurecore.demo` |
| Insurance Agent | `agent@insurecore.demo` |
| Underwriter | `underwriter@insurecore.demo` |
| Claims Officer | `claims@insurecore.demo` |
| Finance Officer | `finance@insurecore.demo` |
| Administrator | `admin@insurecore.demo` |

## Testing Commands
```bash
npm run typecheck
npm run test:unit
npm run test:api
cd services/premium-analytics && pytest -v
npm run test:e2e
```

## Documentation Index
- [Architecture & Diagrams](docs/ARCHITECTURE.md)
- [Database Design & ER Diagram](docs/DATABASE_DESIGN.md)
- [API Documentation](docs/API_DOCUMENTATION.md) & [OpenAPI Spec](docs/openapi.yaml)
- [Security Architecture](docs/SECURITY.md)
- [Testing Strategy](docs/TESTING.md)
- [Deployment & Backup Guide](docs/DEPLOYMENT.md)
- [Incident Simulation & RCA](docs/INCIDENT_RCA.md)
- [Assessment 01–15 Matrix](docs/ASSESSMENT_MATRIX.md)
- [Project Report](docs/PROJECT_REPORT.md) | [Technical Docs](docs/TECHNICAL_DOCUMENTATION.md) | [Demo Guide](docs/DEMO_GUIDE.md) | [Known Limitations](docs/KNOWN_LIMITATIONS.md)
