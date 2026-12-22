import { Role } from "@prisma/client";
import { FastifyReply, FastifyRequest } from "fastify";

export interface AuthUserState {
  id: string;
  role: Role;
  is_active: boolean;
}

export type AuthUserLoader = (userId: string) => Promise<AuthUserState | null>;

export type VerifyJWTHook = (
  request: FastifyRequest,
  reply: FastifyReply,
) => Promise<FastifyReply | void>;

function sendUnauthorized(reply: FastifyReply) {
  return reply.status(401).send({
    status: "error",
    code: "UNAUTHORIZED",
    message: "Unauthorized.",
  });
}

export function createVerifyJWT(findAuthUser: AuthUserLoader): VerifyJWTHook {
  return async function verifyJWT(
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    const authHeader = request.headers.authorization;
    if (!authHeader || !/^Bearer\s+\S+/i.test(authHeader)) {
      return sendUnauthorized(reply);
    }

    try {
      await request.jwtVerify();
    } catch {
      return sendUnauthorized(reply);
    }

    if (request.user.type !== "access") {
      return sendUnauthorized(reply);
    }

    const user = await findAuthUser(request.user.sub);
    if (!user) {
      return sendUnauthorized(reply);
    }

    if (!user.is_active) {
      return reply.status(403).send({
        status: "error",
        code: "USER_DEACTIVATED",
        message:
          "This account has been deactivated. Please contact an administrator.",
      });
    }

    request.user.role = user.role;
  };
}
