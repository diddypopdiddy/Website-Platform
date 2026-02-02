# @aipf/web

React client for the AI Production Framework learning platform.

## Local dev

```sh
cd platform
cp apps/web/.env.example apps/web/.env
npm run dev -w @aipf/web
```

By default the dev server proxies `/api` to `http://localhost:8080` (see `vite.config.ts`).

