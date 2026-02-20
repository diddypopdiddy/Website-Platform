import type { FastifyInstance } from "fastify";

import type { AppContext } from "../context.js";
import { requireActiveEntitlement, requireAuth } from "../auth/middleware.js";

export function registerContentRoutes(app: FastifyInstance, ctx: AppContext) {
  app.get("/content/catalog", async () => {
    return ctx.content.catalog;
  });

  app.get("/content/course/:slug", { preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)] }, async (request, reply) => {
    const slug = (request.params as { slug: string }).slug;
    const course = ctx.content.getCourseBySlug(slug);
    if (!course) return reply.code(404).send({ error: "not_found" });
    return course;
  });
}
