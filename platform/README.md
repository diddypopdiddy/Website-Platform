# AI Production Framework Platform

This folder contains the learning platform implementation (client + server) for the AI Production Framework.

- Marketing site (static HTML/CSS) lives at the repo root.
- Platform lives here under `platform/` as a client-server learning app:
  - `apps/api` (Fastify API): auth, entitlements (Stripe), progress/submissions, scoring, certificates.
  - `apps/web` (React client): interactive course experience.
  - `packages/core`: shared types + scoring/certification logic.

## Quick start (local)

1) Start Postgres

```sh
cd platform
docker compose up -d db
```

2) Configure env files

- Copy `apps/api/.env.example` -> `apps/api/.env`
- Copy `apps/web/.env.example` -> `apps/web/.env`

3) Install and run

```sh
cd platform
npm install
npm run db:generate -w @aipf/api
npm run db:migrate -w @aipf/api
npm run dev
```

Then open:
- Web: http://localhost:5173
- API: http://localhost:8080/health

## Production notes

- Use Postgres (cloud) as the source of truth.
- Configure `STRIPE_*` and webhook signing secret.
- Set cookie `SECURE_COOKIES=true` when behind HTTPS.
- Store certificates in object storage for production (the default local storage is for development).
