import { cpf } from "cpf-cnpj-validator";
import { z } from "zod";

const cpfSchema = z.string().refine(
  (doc) => {
    const cleanDoc = doc.replace(/\D/g, "");
    return cpf.isValid(cleanDoc);
  },
  {
    message: "Invalid CPF format.",
  },
);

const passwordSchema = z
  .string()
  .min(8, "Password must contain at least 8 characters.")
  .max(64, "Password must contain at most 64 characters.");

export const registerUserSchema = z.object({
  name: z.string().trim().min(3, "Name must contain at least 3 characters."),
  document: cpfSchema,
  email: z.email("Invalid email format.").max(256),
  password: passwordSchema,
});

export const authenticateSchema = z.object({
  email: z.email("Invalid email format.").max(256),
  password: z.string().min(1, "Password is required.").max(64),
});

export const userResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  document: z.string(),
  role: z.enum(["ADMIN", "AGENT"]),
  is_active: z.boolean(),
  email_verified_at: z.coerce.date().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Name must contain at least 3 characters.")
      .optional(),
    email: z.email("Invalid email format.").max(256).optional(),
    document: cpfSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.email !== undefined ||
      data.document !== undefined,
    { message: "At least one profile field must be provided." },
  );

export const changePasswordSchema = z
  .object({
    oldPassword: z.string().min(1, "Current password is required.").max(64),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(8).max(64),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const userParamsSchema = z.object({
  id: z.uuid("Invalid user ID format. It must be a valid UUID."),
});

export const searchUsersQuerySchema = z.object({
  query: z.string().default(""),
  page: z.coerce.number().int().min(1).default(1),
  role: z.enum(["ADMIN", "AGENT"]).optional(),
  is_active: z.preprocess((val) => {
    if (val === "true") return true;
    if (val === "false") return false;
    return undefined;
  }, z.boolean().optional()),
});

export const emailOnlySchema = z.object({
  email: z.email("Invalid email format.").max(256),
});

export const verifyEmailSchema = z.object({
  token: z.uuid("Invalid token format."),
});

export const resetPasswordSchema = z
  .object({
    token: z.uuid("Invalid token format."),
    password: passwordSchema,
    confirmPassword: z.string().min(8).max(64),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type RegisterUserBody = z.infer<typeof registerUserSchema>;
export type AuthenticateBody = z.infer<typeof authenticateSchema>;
export type UserResponse = z.infer<typeof userResponseSchema>;
export type UpdateProfileBody = z.infer<typeof updateProfileSchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordSchema>;
export type UserParams = z.infer<typeof userParamsSchema>;
export type SearchUsersQuery = z.infer<typeof searchUsersQuerySchema>;
export type EmailOnlyBody = z.infer<typeof emailOnlySchema>;
export type VerifyEmailBody = z.infer<typeof verifyEmailSchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordSchema>;
