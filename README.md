# FieldVerify API

API for managing B2B merchant field audits and preventing onboarding fraud ("ghost merchants"). Built with Node.js, Fastify, TypeScript, Prisma, PostgreSQL, and AWS S3 (MinIO).

## Overview

Instead of relying only on documents submitted online, FieldVerify requires a field agent to visit the physical location, check in and check out within 100 meters of the merchant, stay for at least 20 minutes, and upload at least 3 photographic evidences before a supervisor can approve the merchant.

## Engineering Highlights

- Modular structure organized by domain (users, merchants, audits) with a single dependency container
- SOLID design with decoupled hash, encryption, storage, and mail providers
- Pluggable audit risk rules that compute a risk score and risk flags on submission and require written justification to approve high-risk audits
- Audit state machine enforcing valid transitions and segregation of duties between agents and supervisors
- Merchant verification with immutable check-in coordinate snapshots preventing stale approvals address changes
- AES-256-GCM encryption with random IV and HMAC-SHA256 blind index for user CPF documents
- Private S3/MinIO bucket with pre-signed PUT URLs, HeadObject size/MIME validation on submit, and temp pre-signed GET URLs on read
- Immutable audit decision log table recording every evaluation and override in a database transaction
- PostgreSQL partial unique index preventing multiple simultaneous pending audits per agent
- Geolocation search using bounding box filtering and clamped Haversine SQL
- Unit tests, Fastify HTTP integration tests, PostgreSQL E2E tests, Swagger UI, Docker, and GitHub Actions CI

## Tech Stack

- Node.js, TypeScript, Fastify 5, Zod 4, Swagger UI
- PostgreSQL 16, Prisma 7
- AWS S3 SDK v3 / MinIO, Nodemailer
- Vitest, ESLint, Prettier, Docker

## Running Locally

```bash
cp .env.example .env
npm install
docker compose up -d
npm run prisma:generate
npm run prisma:deploy
npm run seed
npm run dev
```

- API: `http://localhost:3333`
- Swagger UI: `http://localhost:3333/docs`
- Health check: `http://localhost:3333/health`

## Scripts

- `npm run dev` — start development server
- `npm run build` — build production bundle (`build/server.js`)
- `npm run start` — run production build
- `npm run check` — run lint, type-check, and unit/HTTP tests
- `npm run test:cov` — run tests with coverage
- `npm run test:e2e` — run PostgreSQL E2E tests (requires running database)
- `npm run seed` — create default admin user
