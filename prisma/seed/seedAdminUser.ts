import { prisma } from "../../src/infra/database/prisma";
import { env } from "../../src/infra/env";
import { AesGcmPiiCipherProvider } from "../../src/infra/security/aes-gcm-pii-cipher-provider";
import { BcryptHashProvider } from "../../src/infra/security/bcrypt-hash-provider";

async function seedAdminUser(): Promise<void> {
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@fieldverify.local";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Admin@123456";
  const adminDocument = "52998224725"; //valid CPF for local/dev bootstrap

  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (existingAdmin) {
    console.info("Default supervisor admin already exists.");
    return;
  }

  const hashProvider = new BcryptHashProvider(10);
  const piiCipher = new AesGcmPiiCipherProvider(
    env.ENCRYPTION_KEY,
    env.HMAC_SECRET,
  );

  const cleanCpf = adminDocument.replace(/\D/g, "");
  const passwordHash = await hashProvider.hash(adminPassword);

  await prisma.user.create({
    data: {
      name: "FieldVerify Supervisor",
      email: adminEmail,
      document: piiCipher.encrypt(cleanCpf),
      document_hash: piiCipher.blindIndex(cleanCpf),
      role: "ADMIN",
      is_active: true,
      email_verified_at: new Date(),
      password_hash: passwordHash,
    },
  });

  console.info(`Default supervisor created: ${adminEmail}`);
}

seedAdminUser()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Failed to seed supervisor admin:", error);
    await prisma.$disconnect();
    process.exit(1);
  });
