import "fastify";

declare module "fastify" {
  interface FastifyRequest {
    user?: {
      id: string;
      email: string;
    };
    orgAccess?: {
      organization: {
        id: string;
        name: string;
        slug: string;
        status: "active" | "inactive";
        seatLimit: number;
        aiFeaturesEnabled: boolean;
        ownerUserId: string;
      };
      membership: {
        role: "admin" | "teacher";
        seatAssigned: boolean;
        isOwner: boolean;
      };
      hasSeatAccess: boolean;
    } | null;
    // `fastify-raw-body` adds this when enabled for a route.
    rawBody?: Buffer;
  }
}
