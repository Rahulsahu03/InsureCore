# InsureCore Project Report & Technical Overview

## Executive Summary
InsureCore delivers a complete, modular digital insurance platform covering quote generation, underwriting, versioned policy administration, claims adjudication, idempotent settlements, secure document handling, and advisory claims analytics.

## Key Architectural Decisions
1. **Polyglot Service Separation**: Next.js (UI) + Express (Transactional Business API) + FastAPI (Python `Decimal` Rating & Analytics).
2. **Financial Precision**: All money is stored as integer minor units (`*Minor`) in PostgreSQL and calculated using Python `Decimal` (`ROUND_HALF_UP`).
3. **Claim Consistency Engine**: PostgreSQL `FOR UPDATE` row locking + `@unique` settlement constraint + `Idempotency-Key` middleware guarantees a claim can never be approved or paid twice.
4. **Resilient Background Jobs**: BullMQ + Redis with automatic DB-backed fallback if Redis is unavailable in local environments.
