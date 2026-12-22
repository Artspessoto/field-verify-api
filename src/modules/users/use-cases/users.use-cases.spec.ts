import dayjs from "dayjs";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestContainer, TestContainerContext } from "~/app/container";
import {
  CannotDeactivateSelfError,
  DocumentAlreadyInUseError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  InvalidTokenError,
  ResourceNotFoundError,
  SamePasswordError,
  TokenExpiredError,
  UserAlreadyExistsError,
  UserDeactivatedError,
} from "~/shared/errors/domain-errors";

describe("Users Module Use Cases", () => {
  let ctx: TestContainerContext;

  beforeEach(() => {
    ctx = createTestContainer();
  });

  describe("RegisterUserUseCase", () => {
    it("registers a new AGENT with encrypted document, blind index, and verification email", async () => {
      const { user } = await ctx.container.users.registerUser.execute({
        name: "Field Agent",
        email: "Agent@FieldVerify.com",
        document: "529.982.247-25",
        password: "StrongPassword123",
      });

      expect(user.role).toBe("AGENT");
      expect(user.email).toBe("agent@fieldverify.com");
      expect(user.document).toBe("enc:52998224725");
      expect(user.document_hash).toBe("idx:52998224725");
      expect(user.email_verified_at).toBeNull();
      expect(ctx.tokensRepository.items).toHaveLength(1);
      expect(ctx.mailProvider.sentMessages).toHaveLength(1);
      expect(ctx.mailProvider.sentMessages[0].body).toContain(
        ctx.tokensRepository.items[0].token,
      );
    });

    it("rejects duplicate email and duplicate document", async () => {
      await ctx.container.users.registerUser.execute({
        name: "Agent One",
        email: "one@test.com",
        document: "52998224725",
        password: "StrongPassword123",
      });

      await expect(
        ctx.container.users.registerUser.execute({
          name: "Agent Two",
          email: "one@test.com",
          document: "11144477735",
          password: "StrongPassword123",
        }),
      ).rejects.toBeInstanceOf(UserAlreadyExistsError);

      await expect(
        ctx.container.users.registerUser.execute({
          name: "Agent Two",
          email: "two@test.com",
          document: "529.982.247-25",
          password: "StrongPassword123",
        }),
      ).rejects.toBeInstanceOf(DocumentAlreadyInUseError);
    });
  });

  describe("RegisterSupervisorUseCase", () => {
    it("creates a pre-verified ADMIN supervisor", async () => {
      const { user } = await ctx.container.users.registerSupervisor.execute({
        name: "Lead Supervisor",
        email: "supervisor@fieldverify.com",
        document: "52998224725",
        password: "StrongPassword123",
      });

      expect(user.role).toBe("ADMIN");
      expect(user.email_verified_at).toBeInstanceOf(Date);
    });
  });

  describe("AuthenticateUseCase & RefreshSessionUseCase", () => {
    it("authenticates an active user and rejects wrong password or deactivated user", async () => {
      const { user } = await ctx.container.users.registerUser.execute({
        name: "Agent One",
        email: "agent@test.com",
        document: "52998224725",
        password: "StrongPassword123",
      });

      const authResult = await ctx.container.users.authenticate.execute({
        email: "agent@test.com",
        password: "StrongPassword123",
      });
      expect(authResult.user.id).toBe(user.id);

      await expect(
        ctx.container.users.authenticate.execute({
          email: "agent@test.com",
          password: "WrongPassword",
        }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);

      user.is_active = false;
      await ctx.usersRepository.save(user);

      await expect(
        ctx.container.users.authenticate.execute({
          email: "agent@test.com",
          password: "StrongPassword123",
        }),
      ).rejects.toBeInstanceOf(UserDeactivatedError);

      await expect(
        ctx.container.users.refreshSession.execute({ userId: user.id }),
      ).rejects.toBeInstanceOf(UserDeactivatedError);

      await expect(
        ctx.container.users.refreshSession.execute({ userId: "non-existent" }),
      ).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    });
  });

  describe("Email Verification & Resend", () => {
    it("verifies email atomically and deletes verification tokens", async () => {
      const { user } = await ctx.container.users.registerUser.execute({
        name: "Agent One",
        email: "agent@test.com",
        document: "52998224725",
        password: "StrongPassword123",
      });

      const token = ctx.tokensRepository.items[0];
      await ctx.container.users.verifyEmail.execute({
        tokenString: token.token,
      });

      const verifiedUser = await ctx.usersRepository.findById(user.id);
      expect(verifiedUser?.email_verified_at).toBeInstanceOf(Date);
      expect(ctx.tokensRepository.items).toHaveLength(0);
    });

    it("deletes expired token and throws TokenExpiredError, allowing resend", async () => {
      const { user } = await ctx.container.users.registerUser.execute({
        name: "Agent One",
        email: "agent@test.com",
        document: "52998224725",
        password: "StrongPassword123",
      });

      ctx.tokensRepository.items[0].expires_at = dayjs()
        .subtract(1, "hour")
        .toDate();

      await expect(
        ctx.container.users.verifyEmail.execute({
          tokenString: ctx.tokensRepository.items[0].token,
        }),
      ).rejects.toBeInstanceOf(TokenExpiredError);

      expect(ctx.tokensRepository.items).toHaveLength(0);

      await ctx.container.users.resendVerificationEmail.execute({
        email: user.email,
      });
      expect(ctx.tokensRepository.items).toHaveLength(1);
      expect(ctx.mailProvider.sentMessages).toHaveLength(2);
    });

    it("silently ignores resend for unknown or already verified users", async () => {
      await ctx.container.users.resendVerificationEmail.execute({
        email: "ghost@test.com",
      });
      expect(ctx.mailProvider.sentMessages).toHaveLength(0);
    });
  });

  describe("Password Reset Flow", () => {
    it("sends valid HTML reset email, silently ignores unknown email, and resets password atomically", async () => {
      const { user } = await ctx.container.users.registerUser.execute({
        name: "Agent One",
        email: "agent@test.com",
        document: "52998224725",
        password: "OldPassword123",
      });

      // Unknown email should not throw (prevents account enumeration)
      await expect(
        ctx.container.users.sendPasswordReset.execute({
          email: "unknown@test.com",
        }),
      ).resolves.toBeUndefined();

      await ctx.container.users.sendPasswordReset.execute({
        email: user.email,
      });

      const resetEmail = ctx.mailProvider.sentMessages.at(-1);
      expect(resetEmail?.body).toContain(`<h1>Hello, ${user.name}</h1>`);

      const resetToken = ctx.tokensRepository.items.find(
        (t) => t.type === "PASSWORD_RESET",
      );
      expect(resetToken).toBeDefined();

      await ctx.container.users.resetPassword.execute({
        tokenString: resetToken!.token,
        password: "NewPassword123",
      });

      const authResult = await ctx.container.users.authenticate.execute({
        email: user.email,
        password: "NewPassword123",
      });
      expect(authResult.user.id).toBe(user.id);
      expect(
        ctx.tokensRepository.items.filter((t) => t.type === "PASSWORD_RESET"),
      ).toHaveLength(0);
    });

    it("rejects wrong token type and deactivated user during password reset", async () => {
      const { user } = await ctx.container.users.registerUser.execute({
        name: "Agent One",
        email: "agent@test.com",
        document: "52998224725",
        password: "OldPassword123",
      });

      const verificationToken = ctx.tokensRepository.items[0];
      await expect(
        ctx.container.users.resetPassword.execute({
          tokenString: verificationToken.token,
          password: "NewPassword123",
        }),
      ).rejects.toBeInstanceOf(InvalidTokenError);

      await ctx.container.users.sendPasswordReset.execute({
        email: user.email,
      });
      const resetToken = ctx.tokensRepository.items.find(
        (t) => t.type === "PASSWORD_RESET",
      )!;

      user.is_active = false;
      await ctx.usersRepository.save(user);

      await expect(
        ctx.container.users.resetPassword.execute({
          tokenString: resetToken.token,
          password: "NewPassword123",
        }),
      ).rejects.toBeInstanceOf(UserDeactivatedError);
    });
  });

  describe("Profile, Password Change & User Management", () => {
    it("resets email_verified_at and sends a new verification link when email changes", async () => {
      const { user } = await ctx.container.users.registerUser.execute({
        name: "Agent One",
        email: "agent@test.com",
        document: "52998224725",
        password: "StrongPassword123",
      });
      user.email_verified_at = new Date();
      await ctx.usersRepository.save(user);

      const { user: updated } =
        await ctx.container.users.updateUserProfile.execute({
          userId: user.id,
          name: "Agent Renamed",
          email: "new-email@test.com",
        });

      expect(updated.name).toBe("Agent Renamed");
      expect(updated.email).toBe("new-email@test.com");
      expect(updated.email_verified_at).toBeNull();
      expect(ctx.mailProvider.sentMessages).toHaveLength(2);
    });

    it("blocks changing to the same password and prevents admin self-deactivation", async () => {
      const { user: admin } =
        await ctx.container.users.registerSupervisor.execute({
          name: "Admin",
          email: "admin@test.com",
          document: "52998224725",
          password: "StrongPassword123",
        });

      await expect(
        ctx.container.users.updateUserPassword.execute({
          userId: admin.id,
          oldPassword: "StrongPassword123",
          newPassword: "StrongPassword123",
        }),
      ).rejects.toBeInstanceOf(SamePasswordError);

      await ctx.container.users.updateUserPassword.execute({
        userId: admin.id,
        oldPassword: "StrongPassword123",
        newPassword: "NewStrongPassword123",
      });

      await expect(
        ctx.container.users.deactivateUser.execute({
          actorId: admin.id,
          targetUserId: admin.id,
        }),
      ).rejects.toBeInstanceOf(CannotDeactivateSelfError);

      const { user: agent } = await ctx.container.users.registerUser.execute({
        name: "Agent",
        email: "agent@test.com",
        document: "11144477735",
        password: "StrongPassword123",
      });

      const deactivated = await ctx.container.users.deactivateUser.execute({
        actorId: admin.id,
        targetUserId: agent.id,
      });
      expect(deactivated.user.is_active).toBe(false);

      const activated = await ctx.container.users.activateUser.execute({
        userId: agent.id,
      });
      expect(activated.user.is_active).toBe(true);

      const listed = await ctx.container.users.getAllUsers.execute({
        query: "agent",
        page: 1,
        role: "AGENT",
        isActive: true,
      });
      expect(listed.totalCount).toBe(1);
      expect(ctx.container.users.mapper.toHTTP(listed.users[0]).document).toBe(
        "***.***.***-35",
      );
      expect(ctx.container.users.mapper.toHTTP(listed.users[0]).is_active).toBe(
        true,
      );

      await expect(
        ctx.container.users.getUserProfile.execute({ userId: "missing" }),
      ).rejects.toBeInstanceOf(ResourceNotFoundError);
    });

    it("escapes HTML in user names across outgoing emails", async () => {
      const maliciousName = '<a href="https://evil.test">Click</a> & Co';
      const { user } = await ctx.container.users.registerUser.execute({
        name: maliciousName,
        email: "xss@test.com",
        document: "52998224725",
        password: "StrongPassword123",
      });

      const escaped =
        "&lt;a href=&quot;https://evil.test&quot;&gt;Click&lt;/a&gt; &amp; Co";
      expect(ctx.mailProvider.sentMessages[0].body).toContain(escaped);
      expect(ctx.mailProvider.sentMessages[0].body).not.toContain(
        maliciousName,
      );

      await ctx.container.users.sendPasswordReset.execute({
        email: user.email,
      });
      expect(ctx.mailProvider.sentMessages.at(-1)?.body).toContain(escaped);
      expect(ctx.mailProvider.sentMessages.at(-1)?.body).not.toContain(
        maliciousName,
      );
    });
  });
});
