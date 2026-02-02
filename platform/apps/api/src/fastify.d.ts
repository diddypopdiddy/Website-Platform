import "fastify";

declare module "fastify" {
  interface FastifyRequest {
    user?: {
      id: string;
      email: string;
    };
    // `@fastify/raw-body` adds this when enabled for a route.
    rawBody?: Buffer;
  }
}

