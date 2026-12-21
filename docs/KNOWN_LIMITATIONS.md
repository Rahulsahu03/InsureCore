# Known Limitations & Sandbox Assumptions

1. **Sandbox Integrations**: Payment payouts, KYC verification, email, SMS, and local object storage are functional local sandboxes; no real external financial or identity APIs are called.
2. **Local Redis Fallback**: When Redis is not running locally, document scan jobs fall back to an in-process DB-backed queue rather than a separate BullMQ worker process.
3. **Advisory Analytics**: Anomaly scores from FastAPI are heuristic and advisory only; human staff must make all underwriting and claim decisions.
4. **Environment Access**: Local PostgreSQL database credentials in `.env` must match your local PostgreSQL instance (or use `docker compose up` which provisions PostgreSQL, Redis, and MinIO automatically).
