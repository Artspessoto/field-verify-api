import { FastifyReply } from "fastify";
import { env } from "~/infra/env";

export function setRefreshTokenCookie(
  reply: FastifyReply,
  refreshToken: string,
) {
  return reply.setCookie("refreshToken", refreshToken, {
    path: "/",
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearRefreshTokenCookie(reply: FastifyReply) {
  return reply.clearCookie("refreshToken", {
    path: "/",
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    httpOnly: true,
  });
}
