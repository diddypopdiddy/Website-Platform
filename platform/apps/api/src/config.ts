import { z } from "zod";

const booleanFromEnv = z
  .string()
  .transform((v) => v.trim().toLowerCase())
  .refine((v) => v === "true" || v === "false", "Expected 'true' or 'false'")
  .transform((v) => v === "true");

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8080),
  WEB_ORIGIN: z.string().url(),

  DATABASE_URL: z.string().min(1),

  SESSION_COOKIE_NAME: z.string().min(1).default("aipf_session"),
  // Used as a server-side pepper for hashing session tokens stored in DB.
  SESSION_TOKEN_PEPPER: z.string().min(12),
  SECURE_COOKIES: booleanFromEnv.default("false"),
  COOKIE_DOMAIN: z.string().min(1).optional(),

  STRIPE_SECRET_KEY: z.string().min(1),
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
  STRIPE_PRICE_ID: z.string().min(1),
  STRIPE_SUCCESS_URL: z.string().url(),
  STRIPE_CANCEL_URL: z.string().url(),

  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_MODEL: z.string().min(1).default("gpt-4o-mini"),

  CERT_STORAGE_DIR: z.string().min(1)
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return configSchema.parse(env);
}
