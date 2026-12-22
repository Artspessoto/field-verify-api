import "@fastify/jwt";

export type JwtTokenType = "access" | "refresh";

declare module "@fastify/jwt" {
  export interface FastifyJWT {
    payload: {
      role: "ADMIN" | "AGENT";
      type: JwtTokenType;
    };
    user: {
      sub: string;
      role: "ADMIN" | "AGENT";
      type: JwtTokenType;
    };
  }
}
