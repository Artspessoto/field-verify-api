import { z } from "zod";
import {
  authenticateSchema,
  changePasswordSchema,
  emailOnlySchema,
  registerUserSchema,
  resetPasswordSchema,
  searchUsersQuerySchema,
  updateProfileSchema,
  userParamsSchema,
  userResponseSchema,
  verifyEmailSchema,
} from "./user.schema";

const security = [{ bearerAuth: [] }];

export const registerUserDoc = {
  tags: ["Users"],
  summary: "Register a new field agent account",
  body: registerUserSchema,
  response: {
    201: z.null(),
  },
};

export const registerSupervisorDoc = {
  tags: ["Users"],
  summary: "Register a new supervisor/administrator (Admin only)",
  security,
  body: registerUserSchema,
  response: {
    201: z.object({ user: userResponseSchema }),
  },
};

export const authenticateDoc = {
  tags: ["Sessions"],
  summary: "Authenticate an active user and issue JWT + refresh cookie",
  body: authenticateSchema,
  response: {
    200: z.object({ token: z.string() }),
  },
};

export const refreshTokenDoc = {
  tags: ["Sessions"],
  summary: "Refresh access token using HTTP-only refresh cookie",
  response: {
    200: z.object({ token: z.string() }),
  },
};

export const logoutDoc = {
  tags: ["Sessions"],
  summary: "Clear refresh token cookie",
  response: {
    204: z.null(),
  },
};

export const searchUsersDoc = {
  tags: ["Users"],
  summary: "List and filter users (Admin only)",
  security,
  querystring: searchUsersQuerySchema,
  response: {
    200: z.object({
      users: z.array(userResponseSchema),
      totalCount: z.number(),
    }),
  },
};

export const profileDoc = {
  tags: ["Users"],
  summary: "Get authenticated user profile",
  security,
  response: {
    200: z.object({ user: userResponseSchema }),
  },
};

export const updateProfileDoc = {
  tags: ["Users"],
  summary: "Update authenticated user profile",
  security,
  body: updateProfileSchema,
  response: {
    200: z.object({ user: userResponseSchema }),
  },
};

export const changePasswordDoc = {
  tags: ["Users"],
  summary: "Change authenticated user password",
  security,
  body: changePasswordSchema,
  response: {
    204: z.null(),
  },
};

export const deactivateUserDoc = {
  tags: ["Users"],
  summary: "Deactivate a user account (Admin only)",
  security,
  params: userParamsSchema,
  response: {
    204: z.null(),
  },
};

export const activateUserDoc = {
  tags: ["Users"],
  summary: "Activate a user account (Admin only)",
  security,
  params: userParamsSchema,
  response: {
    204: z.null(),
  },
};

export const sendPasswordResetDoc = {
  tags: ["Users"],
  summary: "Request password reset email (silent 204 to prevent enumeration)",
  body: emailOnlySchema,
  response: {
    204: z.null(),
  },
};

export const resendVerificationDoc = {
  tags: ["Users"],
  summary: "Resend verification email link",
  body: emailOnlySchema,
  response: {
    204: z.null(),
  },
};

export const verifyEmailDoc = {
  tags: ["Users"],
  summary: "Verify user email using verification token",
  body: verifyEmailSchema,
  response: {
    204: z.null(),
  },
};

export const resetPasswordDoc = {
  tags: ["Users"],
  summary: "Reset user password using reset token",
  body: resetPasswordSchema,
  response: {
    204: z.null(),
  },
};
