import { Role } from "@prisma/client";
import { FastifyReply, FastifyRequest } from "fastify";

export function verifyUserRole(requiredRole: Role) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const { role } = request.user;

    if (role !== requiredRole) {
      return reply.status(403).send({
        status: "error",
        code: "FORBIDDEN",
        message: "You do not have permission to access this resource.",
      });
    }
  };
}
