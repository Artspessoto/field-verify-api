import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";
import {
  clearRefreshTokenCookie,
  setRefreshTokenCookie,
} from "~/infra/http/cookie-utils";
import { VerifyJWTHook } from "~/infra/http/middlewares/verify-jwt";
import { verifyUserRole } from "~/infra/http/middlewares/verify-user-role";
import { InvalidRefreshTokenError } from "~/shared/errors/domain-errors";
import {
  activateUserDoc,
  authenticateDoc,
  changePasswordDoc,
  deactivateUserDoc,
  logoutDoc,
  profileDoc,
  refreshTokenDoc,
  registerSupervisorDoc,
  registerUserDoc,
  resendVerificationDoc,
  resetPasswordDoc,
  searchUsersDoc,
  sendPasswordResetDoc,
  updateProfileDoc,
  verifyEmailDoc,
} from "../schemas/user.docs";
import { UsersModule } from "../users.container";

export interface UsersRoutesOptions {
  usersModule: UsersModule;
  verifyJWT: VerifyJWTHook;
}

const strictAuthRateLimit = {
  rateLimit: {
    max: 10,
    timeWindow: "1 minute",
  },
};

export async function usersRoutes(
  app: FastifyInstance,
  { usersModule, verifyJWT }: UsersRoutesOptions,
) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post(
    "/users",
    { schema: registerUserDoc, config: strictAuthRateLimit },
    async (request, reply) => {
      await usersModule.registerUser.execute(request.body);
      return reply.status(201).send(null);
    },
  );

  typedApp.post(
    "/sessions",
    { schema: authenticateDoc, config: strictAuthRateLimit },
    async (request, reply) => {
      const { user } = await usersModule.authenticate.execute(request.body);

      const token = await reply.jwtSign(
        { role: user.role, type: "access" },
        { sign: { sub: user.id } },
      );

      const refreshToken = await reply.jwtSign(
        { role: user.role, type: "refresh" },
        { sign: { sub: user.id, expiresIn: "7d" } },
      );

      setRefreshTokenCookie(reply, refreshToken);
      return reply.status(200).send({ token });
    },
  );

  typedApp.patch(
    "/token/refresh",
    { schema: refreshTokenDoc, config: strictAuthRateLimit },
    async (request, reply) => {
      try {
        await request.jwtVerify({ onlyCookie: true });
      } catch {
        throw new InvalidRefreshTokenError();
      }

      if (request.user.type !== "refresh") {
        throw new InvalidRefreshTokenError();
      }

      const { user } = await usersModule.refreshSession.execute({
        userId: request.user.sub,
      });

      const token = await reply.jwtSign(
        { role: user.role, type: "access" },
        { sign: { sub: user.id } },
      );

      const refreshToken = await reply.jwtSign(
        { role: user.role, type: "refresh" },
        { sign: { sub: user.id, expiresIn: "7d" } },
      );

      setRefreshTokenCookie(reply, refreshToken);
      return reply.status(200).send({ token });
    },
  );

  typedApp.post(
    "/sessions/logout",
    { schema: logoutDoc },
    async (_request, reply) => {
      clearRefreshTokenCookie(reply);
      return reply.status(204).send(null);
    },
  );

  typedApp.post(
    "/users/password/forgot",
    { schema: sendPasswordResetDoc, config: strictAuthRateLimit },
    async (request, reply) => {
      await usersModule.sendPasswordReset.execute(request.body);
      return reply.status(204).send(null);
    },
  );

  typedApp.post(
    "/users/verify-email/resend",
    { schema: resendVerificationDoc, config: strictAuthRateLimit },
    async (request, reply) => {
      await usersModule.resendVerificationEmail.execute(request.body);
      return reply.status(204).send(null);
    },
  );

  typedApp.patch(
    "/users/verify-email",
    { schema: verifyEmailDoc, config: strictAuthRateLimit },
    async (request, reply) => {
      await usersModule.verifyEmail.execute({
        tokenString: request.body.token,
      });
      return reply.status(204).send(null);
    },
  );

  typedApp.patch(
    "/users/password/reset",
    { schema: resetPasswordDoc, config: strictAuthRateLimit },
    async (request, reply) => {
      await usersModule.resetPassword.execute({
        tokenString: request.body.token,
        password: request.body.password,
      });
      return reply.status(204).send(null);
    },
  );

  typedApp.register(async (privateRoutes) => {
    const privateApp = privateRoutes.withTypeProvider<ZodTypeProvider>();
    const adminOnly = { onRequest: [verifyUserRole("ADMIN")] };

    privateApp.addHook("onRequest", verifyJWT);

    privateApp.get("/profile", { schema: profileDoc }, async (req, reply) => {
      const { user } = await usersModule.getUserProfile.execute({
        userId: req.user.sub,
      });
      return reply.status(200).send({ user: usersModule.mapper.toHTTP(user) });
    });

    privateApp.patch(
      "/profile",
      { schema: updateProfileDoc },
      async (req, reply) => {
        const { user } = await usersModule.updateUserProfile.execute({
          userId: req.user.sub,
          ...req.body,
        });
        return reply
          .status(200)
          .send({ user: usersModule.mapper.toHTTP(user) });
      },
    );

    privateApp.patch(
      "/profile/password",
      { schema: changePasswordDoc },
      async (req, reply) => {
        await usersModule.updateUserPassword.execute({
          userId: req.user.sub,
          oldPassword: req.body.oldPassword,
          newPassword: req.body.newPassword,
        });
        return reply.status(204).send(null);
      },
    );

    privateApp.post(
      "/users/supervisors",
      { ...adminOnly, schema: registerSupervisorDoc },
      async (req, reply) => {
        const { user } = await usersModule.registerSupervisor.execute(req.body);
        return reply
          .status(201)
          .send({ user: usersModule.mapper.toHTTP(user) });
      },
    );

    privateApp.get(
      "/users/list",
      { ...adminOnly, schema: searchUsersDoc },
      async (req, reply) => {
        const { users, totalCount } = await usersModule.getAllUsers.execute({
          query: req.query.query,
          page: req.query.page,
          role: req.query.role,
          isActive: req.query.is_active,
        });

        return reply.status(200).send({
          users: usersModule.mapper.toHTTPList(users),
          totalCount,
        });
      },
    );

    privateApp.patch(
      "/users/:id/deactivate",
      { ...adminOnly, schema: deactivateUserDoc },
      async (req, reply) => {
        await usersModule.deactivateUser.execute({
          actorId: req.user.sub,
          targetUserId: req.params.id,
        });
        return reply.status(204).send(null);
      },
    );

    privateApp.patch(
      "/users/:id/activate",
      { ...adminOnly, schema: activateUserDoc },
      async (req, reply) => {
        await usersModule.activateUser.execute({ userId: req.params.id });
        return reply.status(204).send(null);
      },
    );
  });
}
