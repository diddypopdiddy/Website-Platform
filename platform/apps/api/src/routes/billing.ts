import type { FastifyInstance } from "fastify";
import { z } from "zod";

import type { AppContext } from "../context.js";
import { requireAuth } from "../auth/middleware.js";
import { ensureStripeCustomerId, handleStripeWebhook } from "../billing/stripe.js";

const checkoutBodySchema = z
  .object({
    // Reserved for future plan selection.
    priceId: z.string().optional()
  })
  .optional();

export function registerBillingRoutes(app: FastifyInstance, ctx: AppContext) {
  app.post("/billing/checkout", { preHandler: requireAuth(ctx) }, async (request) => {
    checkoutBodySchema.parse(request.body);

    const user = request.user!;
    const customerId = await ensureStripeCustomerId(ctx.db, ctx.stripe, user);
    const session = await ctx.stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: ctx.config.STRIPE_PRICE_ID, quantity: 1 }],
      customer: customerId,
      allow_promotion_codes: true,
      success_url: ctx.config.STRIPE_SUCCESS_URL,
      cancel_url: ctx.config.STRIPE_CANCEL_URL,
      client_reference_id: user.id,
      metadata: { userId: user.id },
      subscription_data: {
        metadata: { userId: user.id }
      }
    });

    return { url: session.url };
  });

  // Stripe needs the raw body for signature verification.
  app.post(
    "/billing/stripe/webhook",
    { config: { rawBody: true } },
    async (request, reply) => {
      const signature = request.headers["stripe-signature"];
      if (!signature || Array.isArray(signature)) return reply.code(400).send({ error: "missing_signature" });
      if (!request.rawBody) return reply.code(400).send({ error: "missing_raw_body" });

      try {
        await handleStripeWebhook(ctx.db, ctx.stripe, ctx.config, request.rawBody, signature);
      } catch (err) {
        request.log.error({ err }, "stripe_webhook_error");
        return reply.code(400).send({ error: "invalid_webhook" });
      }

      return { received: true };
    }
  );
}

