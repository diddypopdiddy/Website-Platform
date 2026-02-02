import type { FastifyInstance } from "fastify";

import type { AppContext } from "../context.js";

export function registerContentRoutes(app: FastifyInstance, ctx: AppContext) {
  app.get("/content/catalog", async () => {
    return ctx.content.catalog;
  });

  app.get("/content/course/:slug", async (request, reply) => {
    const slug = (request.params as { slug: string }).slug;
    const course = ctx.content.getCourseBySlug(slug);
    if (!course) return reply.code(404).send({ error: "not_found" });
    return course;
  });
}

