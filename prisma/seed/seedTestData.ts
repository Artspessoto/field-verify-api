import dayjs from "dayjs";
import { prisma } from "../../src/infra/database/prisma";
import { env } from "../../src/infra/env";
import { AesGcmPiiCipherProvider } from "../../src/infra/security/aes-gcm-pii-cipher-provider";
import { BcryptHashProvider } from "../../src/infra/security/bcrypt-hash-provider";

export const TEST_USERS = {
  admin: {
    name: "FieldVerify Supervisor",
    email: "admin@fieldverify.local",
    document: "52998224725",
    password: "Admin@123456",
    role: "ADMIN" as const,
    verified: true,
  },
  agent: {
    name: "Agente Campo Principal",
    email: "agent@fieldverify.local",
    document: "11144477735",
    password: "Agent@123456",
    role: "AGENT" as const,
    verified: true,
  },
  agentUnverified: {
    name: "Agente Pendente Verificação",
    email: "pending.agent@fieldverify.local",
    document: "04309035450",
    password: "Agent@123456",
    role: "AGENT" as const,
    verified: false,
  },
};

export const TEST_MERCHANTS = {
  superbomAssis: {
    name: "Supermercado Superbom",
    address:
      "Av. Abílio Duarte de Souza, 197 - Vila Rosangela, Assis - SP, 19813-000",
    tax_identification: "53135232000113",
    latitude: -22.648697284487405,
    longitude: -50.41047488831779,
    is_active: true,
  },
  padariaAssis: {
    name: "Padaria Central Assis",
    address: "Rua Floriano Peixoto, 420 - Centro, Assis - SP",
    tax_identification: "11222333000181",
    latitude: -22.6502,
    longitude: -50.4104,
    is_active: true,
  },
  inactiveAssis: {
    name: "Comércio Inativo Exemplo",
    address: "Av. Rui Barbosa, 900 - Centro, Assis - SP",
    tax_identification: "45997418000153",
    latitude: -22.649,
    longitude: -50.411,
    is_active: false,
  },
  bistroSaoPaulo: {
    name: "Bistro Paulista Ltda",
    address: "Av. Paulista, 1000 - Bela Vista, São Paulo - SP",
    tax_identification: "33000167000101",
    latitude: -23.561414,
    longitude: -46.655881,
    is_active: true,
  },
};

async function seedTestData(): Promise<void> {
  const hashProvider = new BcryptHashProvider(10);
  const piiCipher = new AesGcmPiiCipherProvider(
    env.ENCRYPTION_KEY,
    env.HMAC_SECRET,
  );

  const createdUsers: Record<string, { id: string; email: string }> = {};

  for (const [key, data] of Object.entries(TEST_USERS)) {
    const existing = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existing) {
      createdUsers[key] = { id: existing.id, email: existing.email };
      continue;
    }

    const cleanCpf = data.document.replace(/\D/g, "");
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        document: piiCipher.encrypt(cleanCpf),
        document_hash: piiCipher.blindIndex(cleanCpf),
        password_hash: await hashProvider.hash(data.password),
        role: data.role,
        is_active: true,
        email_verified_at: data.verified ? new Date() : null,
      },
    });

    createdUsers[key] = { id: user.id, email: user.email };
  }

  let verificationTokenValue: string | null = null;
  const unverifiedUser = await prisma.user.findUnique({
    where: { email: TEST_USERS.agentUnverified.email },
  });

  if (unverifiedUser && !unverifiedUser.email_verified_at) {
    const existingToken = await prisma.token.findFirst({
      where: {
        user_id: unverifiedUser.id,
        type: "EMAIL_VERIFICATION",
        expires_at: { gt: new Date() },
      },
    });

    if (existingToken) {
      verificationTokenValue = existingToken.token;
    } else {
      const createdToken = await prisma.token.create({
        data: {
          user_id: unverifiedUser.id,
          type: "EMAIL_VERIFICATION",
          expires_at: dayjs().add(24, "hours").toDate(),
        },
      });
      verificationTokenValue = createdToken.token;
    }
  }

  const createdMerchants: Record<string, { id: string; name: string }> = {};

  for (const [key, data] of Object.entries(TEST_MERCHANTS)) {
    const existing = await prisma.merchant.findUnique({
      where: { tax_identification: data.tax_identification },
    });

    if (existing) {
      createdMerchants[key] = { id: existing.id, name: existing.name };
      continue;
    }

    const merchant = await prisma.merchant.create({ data });
    createdMerchants[key] = { id: merchant.id, name: merchant.name };
  }

  console.info("\n=== FieldVerify Test Data Ready ===");
  console.info("\nUsers:");
  console.info(
    `  ADMIN:           ${TEST_USERS.admin.email} / ${TEST_USERS.admin.password} (id: ${createdUsers.admin.id})`,
  );
  console.info(
    `  AGENT (ativo):   ${TEST_USERS.agent.email} / ${TEST_USERS.agent.password} (id: ${createdUsers.agent.id})`,
  );
  console.info(
    `  AGENT (pending): ${TEST_USERS.agentUnverified.email} / ${TEST_USERS.agentUnverified.password} (id: ${createdUsers.agentUnverified.id})`,
  );
  if (verificationTokenValue) {
    console.info(`  VERIFICATION_TOKEN: ${verificationTokenValue}`);
  }

  console.info("\nMerchants:");
  console.info(
    `  Supermercado Superbom (Assis - ativo):  ${createdMerchants.superbomAssis.id}`,
  );
  console.info(
    `  Padaria Central Assis (Assis - ativo):  ${createdMerchants.padariaAssis.id}`,
  );
  console.info(
    `  Comércio Inativo (Assis - inativo):     ${createdMerchants.inactiveAssis.id}`,
  );
  console.info(
    `  Bistro Paulista (SP - >10km de Assis):  ${createdMerchants.bistroSaoPaulo.id}`,
  );
  console.info("\n===================================\n");
}

seedTestData()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Failed to seed test data:", error);
    await prisma.$disconnect();
    process.exit(1);
  });
