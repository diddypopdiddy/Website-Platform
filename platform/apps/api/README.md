# @aipf/api

Fastify API for the AI Production Framework learning platform.

## What it does

- Auth: email/password + server-side sessions (cookie + DB session table)
- Entitlements: Stripe subscription enforced on protected routes
- Persistence: Postgres is the source of truth for progress + submissions + certificates
- Scoring + certificates: uses `@aipf/core` for evaluation, generates a PDF certificate

## Local dev

1) Start Postgres

```sh
cd platform
docker compose up -d db
```

2) Configure env

```sh
cp apps/api/.env.example apps/api/.env
```

3) Generate & run migrations

```sh
cd platform
npm run db:generate -w @aipf/api
npm run db:migrate -w @aipf/api
```

4) Run

```sh
cd platform
npm run dev -w @aipf/api
```

Health: http://localhost:8080/health

## Stripe webhooks (dev)

Set these in `apps/api/.env`:
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_ID`

Then expose localhost and forward events to:

- `POST http://localhost:8080/api/billing/stripe/webhook`

