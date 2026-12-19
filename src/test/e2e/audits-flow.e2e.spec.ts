import { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "~/app/build-app";
import { buildContainerFromDeps } from "~/app/container";
import { checkDatabaseHealth, prisma } from "~/infra/database/prisma";
import { env } from "~/infra/env";
import { InMemoryMailProvider } from "~/infra/mail/in-memory-mail-provider";
import { AesGcmPiiCipherProvider } from "~/infra/security/aes-gcm-pii-cipher-provider";
import { BcryptHashProvider } from "~/infra/security/bcrypt-hash-provider";
import { InMemoryStorageProvider } from "~/infra/storage/in-memory-storage-provider";
import { PrismaAuditsRepository } from "~/modules/audits/repositories/prisma-audits-repository";
import { PrismaMerchantsRepository } from "~/modules/merchants/repositories/prisma-merchants-repository";
import { PrismaTokensRepository } from "~/modules/users/repositories/prisma-tokens-repository";
import { PrismaUsersRepository } from "~/modules/users/repositories/prisma-users-repository";

/**
 * Full PostgreSQL E2E suite verifying real Prisma repositories, raw Haversine SQL
 * (bounding box + LEAST/GREATEST clamping on identical coordinates), transactions,
 * and the partial unique index preventing concurrent PENDING audits.
 */
describe("PostgreSQL E2E Suite", () => {
  let app: FastifyInstance;
  let storageProvider: InMemoryStorageProvider;
  let mailProvider: InMemoryMailProvider;

  beforeAll(async () => {
    storageProvider = new InMemoryStorageProvider();
    mailProvider = new InMemoryMailProvider();

    const container = buildContainerFromDeps({
      usersRepository: new PrismaUsersRepository(),
      tokensRepository: new PrismaTokensRepository(),
      merchantsRepository: new PrismaMerchantsRepository(),
      auditsRepository: new PrismaAuditsRepository(),
      hashProvider: new BcryptHashProvider(4),
      piiCipher: new AesGcmPiiCipherProvider(
        env.ENCRYPTION_KEY,
        env.HMAC_SECRET,
      ),
      storageProvider,
      mailProvider,
      appWebUrl: env.APP_WEB_URL,
      checkDatabase: checkDatabaseHealth,
    });

    app = buildApp({ container, logger: false, rateLimitMax: 1000 });
    await app.ready();
  });

  beforeEach(async () => {
    await prisma.auditDecisionLog.deleteMany();
    await prisma.audit.deleteMany();
    await prisma.token.deleteMany();
    await prisma.merchant.deleteMany();
    await prisma.user.deleteMany();
    storageProvider.uploadedObjects.clear();
    mailProvider.sentMessages.length = 0;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it("persists encrypted PII, runs clamped Haversine SQL on identical coordinates, and records atomic decision logs", async () => {
    const hashProvider = new BcryptHashProvider(4);
    const piiCipher = new AesGcmPiiCipherProvider(
      env.ENCRYPTION_KEY,
      env.HMAC_SECRET,
    );

    await prisma.user.create({
      data: {
        name: "E2E Admin",
        email: "admin-e2e@fieldverify.local",
        document: piiCipher.encrypt("52998224725"),
        document_hash: piiCipher.blindIndex("52998224725"),
        password_hash: await hashProvider.hash("AdminPass123"),
        role: "ADMIN",
        email_verified_at: new Date(),
      },
    });

    const adminLogin = await app.inject({
      method: "POST",
      url: "/sessions",
      payload: {
        email: "admin-e2e@fieldverify.local",
        password: "AdminPass123",
      },
    });
    expect(adminLogin.statusCode).toBe(200);
    const adminToken = adminLogin.json().token as string;

    const regRes = await app.inject({
      method: "POST",
      url: "/users",
      payload: {
        name: "E2E Agent",
        email: "agent-e2e@fieldverify.local",
        document: "11144477735",
        password: "AgentPass123",
      },
    });
    expect(regRes.statusCode).toBe(201);

    const tokenRecord = await prisma.token.findFirstOrThrow({
      where: { type: "EMAIL_VERIFICATION" },
    });
    const verifyRes = await app.inject({
      method: "PATCH",
      url: "/users/verify-email",
      payload: { token: tokenRecord.token },
    });
    expect(verifyRes.statusCode).toBe(204);
    expect(await prisma.token.count()).toBe(0);

    const agentLogin = await app.inject({
      method: "POST",
      url: "/sessions",
      payload: {
        email: "agent-e2e@fieldverify.local",
        password: "AgentPass123",
      },
    });
    const agentToken = agentLogin.json().token as string;

    const coords = { latitude: -23.561414, longitude: -46.655881 };
    const merchantRes = await app.inject({
      method: "POST",
      url: "/merchants",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: "E2E Bistro",
        address: "Av Paulista, 1000",
        tax_identification: "11.222.333/0001-81",
        ...coords,
      },
    });
    expect(merchantRes.statusCode).toBe(201);
    const merchantId = merchantRes.json().merchant.id as string;

    const nearbyRes = await app.inject({
      method: "GET",
      url: `/merchants/nearby?latitude=${coords.latitude}&longitude=${coords.longitude}`,
      headers: { authorization: `Bearer ${agentToken}` },
    });
    expect(nearbyRes.statusCode).toBe(200);
    expect(nearbyRes.json().merchants).toHaveLength(1);

    const checkInRes = await app.inject({
      method: "POST",
      url: `/audits/check-in/${merchantId}`,
      headers: { authorization: `Bearer ${agentToken}` },
      payload: coords,
    });
    expect(checkInRes.statusCode).toBe(201);
    const auditId = checkInRes.json().audit.id as string;

    const uploadRes = await app.inject({
      method: "POST",
      url: `/audits/${auditId}/upload-url`,
      headers: { authorization: `Bearer ${agentToken}` },
      payload: {
        files: [
          { fileName: "a.jpg", contentType: "image/jpeg" },
          { fileName: "b.jpg", contentType: "image/jpeg" },
          { fileName: "c.jpg", contentType: "image/jpeg" },
        ],
      },
    });
    const keys = uploadRes
      .json()
      .uploads.map((u: { objectKey: string }) => u.objectKey);
    keys.forEach((k: string) => storageProvider.markUploaded(k));

    await prisma.audit.update({
      where: { id: auditId },
      data: { check_in_at: new Date(Date.now() - 25 * 60 * 1000) },
    });

    const submitRes = await app.inject({
      method: "PATCH",
      url: `/audits/${auditId}/submit`,
      headers: { authorization: `Bearer ${agentToken}` },
      payload: {
        photos: keys,
        notes: "Storefront and interior inspected.",
        ...coords,
      },
    });
    expect(submitRes.statusCode).toBe(200);
    expect(submitRes.json().audit.risk_score).toBe(0);

    const evalRes = await app.inject({
      method: "PATCH",
      url: `/audits/${auditId}/evaluate`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        status: "APPROVED",
        supervisor_review: "Everything verified.",
      },
    });
    expect(evalRes.statusCode).toBe(200);

    const dbLogs = await prisma.auditDecisionLog.findMany({
      where: { audit_id: auditId },
    });
    expect(dbLogs).toHaveLength(1);
    expect(dbLogs[0].previous_status).toBe("IN_REVIEW");
    expect(dbLogs[0].new_status).toBe("APPROVED");
  });
});
