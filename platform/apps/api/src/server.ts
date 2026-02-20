import path from "node:path";
import { fileURLToPath } from "node:url";

import Fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rawBody from "fastify-raw-body";
import rateLimit from "@fastify/rate-limit";
import { sql } from "drizzle-orm";
import { ZodError } from "zod";

import type { Config } from "./config.js";
import { loadContentStore } from "./content/store.js";
import { createDb } from "./db/client.js";
import { createStripe } from "./billing/stripe.js";
import type { AppContext } from "./context.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerBillingRoutes } from "./routes/billing.js";
import { registerContentRoutes } from "./routes/content.js";
import { registerAppRoutes } from "./routes/app.js";
import { registerOrganizationRoutes } from "./routes/orgs.js";

export async function buildServer(config: Config) {
  const app = Fastify({
    logger: true,
    trustProxy: config.NODE_ENV === "production"
  });

  app.setErrorHandler((err, request, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: "validation_error", issues: err.issues });
    }

    const statusCode = typeof (err as { statusCode?: unknown }).statusCode === "number"
      ? (err as { statusCode: number }).statusCode
      : 500;
    if (statusCode >= 400 && statusCode < 500) {
      const message = err instanceof Error ? err.message : "request_error";
      return reply.code(statusCode).send({
        error: (err as { code?: string }).code ?? "bad_request",
        message
      });
    }

    request.log.error({ err }, "unhandled_error");
    return reply.code(500).send({ error: "internal_error" });
  });

  const { db, client } = createDb(config.DATABASE_URL);
  const content = await loadContentStore();
  const stripe = createStripe(config);

  const here = path.dirname(fileURLToPath(import.meta.url));
  const packageRoot = path.resolve(here, ".."); // src|dist -> package root
  const certStorageDir = path.isAbsolute(config.CERT_STORAGE_DIR)
    ? config.CERT_STORAGE_DIR
    : path.resolve(packageRoot, config.CERT_STORAGE_DIR);

  const ctx: AppContext = { config, db, stripe, content, certStorageDir };

  await app.register(cookie);
  await app.register(cors, {
    origin: config.WEB_ORIGIN,
    credentials: true
  });
  await app.register(helmet);
  await app.register(rateLimit, { max: 100, timeWindow: "1 minute" });
  await app.register(rawBody, { field: "rawBody", global: false, runFirst: true });

  app.setNotFoundHandler((_, reply) => {
    return reply.code(404).send({ error: "not_found" });
  });

  app.get("/health", async () => {
    await db.execute(sql`select 1 as ok`);
    return { ok: true };
  });

  await app.register(async (api) => {
    registerAuthRoutes(api, ctx);
    registerContentRoutes(api, ctx);
    registerBillingRoutes(api, ctx);
    registerOrganizationRoutes(api, ctx);
    registerAppRoutes(api, ctx);
  }, { prefix: "/api" });

  app.addHook("onClose", async () => {
    await client.end({ timeout: 5 });
  });

  return app;
}
