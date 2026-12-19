import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { z } from "zod";

function loadOptionalEnvFiles() {
  const currentEnv = process.env.NODE_ENV || "dev";
  const envSpecificFile = `.env.${currentEnv}`;

  if (existsSync(envSpecificFile)) {
    loadEnvFile(envSpecificFile);
    return;
  }

  if (existsSync(".env")) {
    loadEnvFile(".env");
  }
}

loadOptionalEnvFiles();

const envSchema = z.object({
  NODE_ENV: z.enum(["dev", "test", "production"]).default("dev"),
  PORT: z.coerce.number().int().positive().default(3333),
  APP_WEB_URL: z.url().default("http://localhost:3000"),

  JWT_SECRET: z.string().min(1, "JWT_SECRET is required for security."),
  ENCRYPTION_KEY: z
    .string()
    .refine(
      (value) => Buffer.byteLength(value, "utf8") === 32,
      "ENCRYPTION_KEY must be exactly 32 UTF-8 bytes long.",
    ),
  HMAC_SECRET: z.string().min(16).optional(),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required."),

  AWS_REGION: z.string().default("us-east-1"),
  AWS_S3_BUCKET: z.string().min(1).default("fieldverify-uploads"),
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
  AWS_ENDPOINT_URL: z.url().optional(),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default("FieldVerify <noreply@fieldverify.com>"),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error(
    "Invalid environment variables:",
    z.treeifyError(parsedEnv.error),
  );
  throw new Error("Invalid environment variables.");
}

export const env = parsedEnv.data;
