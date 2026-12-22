import { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "~/app/build-app";
import { createTestContainer, TestContainerContext } from "~/app/container";

const MERCHANT_COORDS = {
  latitude: -23.561414,
  longitude: -46.655881,
};

describe("HTTP Integration & Contract Suite (Fastify inject)", () => {
  let app: FastifyInstance;
  let ctx: TestContainerContext;

  async function seedAndLoginAdmin(): Promise<{
    adminId: string;
    adminToken: string;
  }> {
    const { user: admin } =
      await ctx.container.users.registerSupervisor.execute({
        name: "Primary Supervisor",
        email: "admin@fieldverify.local",
        document: "52998224725",
        password: "AdminPassword123",
      });

    const loginRes = await app.inject({
      method: "POST",
      url: "/sessions",
      payload: {
        email: "admin@fieldverify.local",
        password: "AdminPassword123",
      },
    });

    expect(loginRes.statusCode).toBe(200);
    return { adminId: admin.id, adminToken: loginRes.json().token };
  }

  beforeEach(async () => {
    vi.useRealTimers();
    ctx = createTestContainer();
    app = buildApp({
      container: ctx.container,
      logger: false,
      rateLimitMax: 1000,
    });
    await app.ready();
  });

  afterEach(async () => {
    vi.useRealTimers();
    await app.close();
  });

  it("exposes /health readiness probe and OpenAPI /docs/json schema", async () => {
    const healthRes = await app.inject({ method: "GET", url: "/health" });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json().status).toBe("ok");
    expect(healthRes.json().database).toBe("up");

    const docsRes = await app.inject({ method: "GET", url: "/docs/json" });
    expect(docsRes.statusCode).toBe(200);
    const docs = docsRes.json();
    expect(docs.openapi).toBeDefined();
    expect(docs.paths["/audits/check-in/{merchant_id}"]).toBeDefined();

    const degradedApp = buildApp({
      container: { ...ctx.container, checkDatabase: async () => false },
      logger: false,
    });
    await degradedApp.ready();
    const degradedRes = await degradedApp.inject({
      method: "GET",
      url: "/health",
    });
    expect(degradedRes.statusCode).toBe(503);
    expect(degradedRes.json().status).toBe("degraded");
    await degradedApp.close();
  });

  it("returns 400 VALIDATION_ERROR (never 500) on invalid Zod payloads", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/users",
      payload: {
        name: "A",
        email: "not-an-email",
        document: "123",
        password: "123",
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("VALIDATION_ERROR");
  });

  it("runs complete user auth, refresh cookie, profile, password reset, and admin RBAC flows", async () => {
    const { adminId, adminToken } = await seedAndLoginAdmin();

    // Register field agent
    const registerRes = await app.inject({
      method: "POST",
      url: "/users",
      payload: {
        name: "Field Agent One",
        email: "agent@fieldverify.local",
        document: "11144477735",
        password: "AgentPassword123",
      },
    });
    expect(registerRes.statusCode).toBe(201);

    // Resend verification & verify email
    const resendRes = await app.inject({
      method: "POST",
      url: "/users/verify-email/resend",
      payload: { email: "agent@fieldverify.local" },
    });
    expect(resendRes.statusCode).toBe(204);

    const verificationToken = ctx.tokensRepository.items.at(-1)!.token;
    const verifyRes = await app.inject({
      method: "PATCH",
      url: "/users/verify-email",
      payload: { token: verificationToken },
    });
    expect(verifyRes.statusCode).toBe(204);

    // Login -> receives JWT and HttpOnly refresh cookie
    const authRes = await app.inject({
      method: "POST",
      url: "/sessions",
      payload: {
        email: "agent@fieldverify.local",
        password: "AgentPassword123",
      },
    });
    expect(authRes.statusCode).toBe(200);
    expect(authRes.json().token).toEqual(expect.any(String));

    const refreshCookie = authRes.cookies.find(
      (cookie) => cookie.name === "refreshToken",
    );
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie?.httpOnly).toBe(true);

    // Refresh fails without cookie, succeeds with cookie
    const noCookieRefresh = await app.inject({
      method: "PATCH",
      url: "/token/refresh",
    });
    expect(noCookieRefresh.statusCode).toBe(401);

    const refreshRes = await app.inject({
      method: "PATCH",
      url: "/token/refresh",
      cookies: { refreshToken: refreshCookie!.value },
    });
    expect(refreshRes.statusCode).toBe(200);
    const agentToken = refreshRes.json().token as string;

    // Profile exposes masked CPF and is_active
    const profileRes = await app.inject({
      method: "GET",
      url: "/profile",
      headers: { authorization: `Bearer ${agentToken}` },
    });
    expect(profileRes.statusCode).toBe(200);
    expect(profileRes.json().user.document).toBe("***.***.***-35");
    expect(profileRes.json().user.is_active).toBe(true);

    // Update profile name & change password
    const updateProfileRes = await app.inject({
      method: "PATCH",
      url: "/profile",
      headers: { authorization: `Bearer ${agentToken}` },
      payload: { name: "Field Agent Updated" },
    });
    expect(updateProfileRes.statusCode).toBe(200);
    expect(updateProfileRes.json().user.name).toBe("Field Agent Updated");

    const changePwdRes = await app.inject({
      method: "PATCH",
      url: "/profile/password",
      headers: { authorization: `Bearer ${agentToken}` },
      payload: {
        oldPassword: "AgentPassword123",
        newPassword: "AgentPassword456",
        confirmPassword: "AgentPassword456",
      },
    });
    expect(changePwdRes.statusCode).toBe(204);

    // Forgot password returns silent 204 for unknown email and resets for valid user
    const unknownForgot = await app.inject({
      method: "POST",
      url: "/users/password/forgot",
      payload: { email: "does-not-exist@fieldverify.local" },
    });
    expect(unknownForgot.statusCode).toBe(204);

    const validForgot = await app.inject({
      method: "POST",
      url: "/users/password/forgot",
      payload: { email: "agent@fieldverify.local" },
    });
    expect(validForgot.statusCode).toBe(204);

    const resetToken = ctx.tokensRepository.items.find(
      (t) => t.type === "PASSWORD_RESET",
    )!.token;
    const resetRes = await app.inject({
      method: "PATCH",
      url: "/users/password/reset",
      payload: {
        token: resetToken,
        password: "AgentPassword789",
        confirmPassword: "AgentPassword789",
      },
    });
    expect(resetRes.statusCode).toBe(204);

    // Agent is forbidden (403) on admin-only routes
    const agentListUsersRes = await app.inject({
      method: "GET",
      url: "/users/list",
      headers: { authorization: `Bearer ${agentToken}` },
    });
    expect(agentListUsersRes.statusCode).toBe(403);

    // Admin provisions another supervisor & manages users
    const createSupRes = await app.inject({
      method: "POST",
      url: "/users/supervisors",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: "Second Supervisor",
        email: "sup2@fieldverify.local",
        document: "71428793860",
        password: "SupPassword123",
      },
    });
    expect(createSupRes.statusCode).toBe(201);
    expect(createSupRes.json().user.role).toBe("ADMIN");

    const listUsersRes = await app.inject({
      method: "GET",
      url: "/users/list?role=AGENT&is_active=true",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(listUsersRes.statusCode).toBe(200);
    expect(listUsersRes.json().totalCount).toBe(1);
    const agentId = listUsersRes.json().users[0].id as string;

    // Admin cannot self-deactivate
    const selfDeactivateRes = await app.inject({
      method: "PATCH",
      url: `/users/${adminId}/deactivate`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(selfDeactivateRes.statusCode).toBe(400);

    // Admin deactivates and reactivates agent
    const deactivateRes = await app.inject({
      method: "PATCH",
      url: `/users/${agentId}/deactivate`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(deactivateRes.statusCode).toBe(204);

    // Deactivated user is immediately blocked even with a still-valid access token
    const deactivatedProfileRes = await app.inject({
      method: "GET",
      url: "/profile",
      headers: { authorization: `Bearer ${agentToken}` },
    });
    expect(deactivatedProfileRes.statusCode).toBe(403);
    expect(deactivatedProfileRes.json().code).toBe("USER_DEACTIVATED");

    const activateRes = await app.inject({
      method: "PATCH",
      url: `/users/${agentId}/activate`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(activateRes.statusCode).toBe(204);

    // Logout clears refresh cookie
    const logoutRes = await app.inject({
      method: "POST",
      url: "/sessions/logout",
    });
    expect(logoutRes.statusCode).toBe(204);
  });

  it("enforces token type isolation and blocks deactivated admins immediately", async () => {
    const { adminToken } = await seedAndLoginAdmin();

    // Provision a second admin and log them in
    const sup2Res = await app.inject({
      method: "POST",
      url: "/users/supervisors",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: "Second Supervisor",
        email: "sup2@fieldverify.local",
        document: "71428793860",
        password: "SupPassword123",
      },
    });
    expect(sup2Res.statusCode).toBe(201);
    const sup2Id = sup2Res.json().user.id as string;

    const sup2Login = await app.inject({
      method: "POST",
      url: "/sessions",
      payload: {
        email: "sup2@fieldverify.local",
        password: "SupPassword123",
      },
    });
    expect(sup2Login.statusCode).toBe(200);
    const sup2AccessToken = sup2Login.json().token as string;
    const sup2RefreshCookie = sup2Login.cookies.find(
      (cookie) => cookie.name === "refreshToken",
    )!;

    // 1. Refresh cookie alone must NOT authenticate protected routes
    const cookieOnlyProfile = await app.inject({
      method: "GET",
      url: "/profile",
      cookies: { refreshToken: sup2RefreshCookie.value },
    });
    expect(cookieOnlyProfile.statusCode).toBe(401);

    // 2. Refresh token sent in Authorization Bearer header must be rejected
    const refreshAsBearer = await app.inject({
      method: "GET",
      url: "/profile",
      headers: { authorization: `Bearer ${sup2RefreshCookie.value}` },
    });
    expect(refreshAsBearer.statusCode).toBe(401);

    // 3. Access token stuffed into refreshToken cookie must be rejected on /token/refresh
    const accessAsRefresh = await app.inject({
      method: "PATCH",
      url: "/token/refresh",
      cookies: { refreshToken: sup2AccessToken },
    });
    expect(accessAsRefresh.statusCode).toBe(401);
    expect(accessAsRefresh.json().code).toBe("INVALID_REFRESH_TOKEN");

    // 4. Deactivated admin cannot access admin endpoints with an existing access token
    const deactivateSup2 = await app.inject({
      method: "PATCH",
      url: `/users/${sup2Id}/deactivate`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(deactivateSup2.statusCode).toBe(204);

    const blockedMerchantCreate = await app.inject({
      method: "POST",
      url: "/merchants",
      headers: { authorization: `Bearer ${sup2AccessToken}` },
      payload: {
        name: "Unauthorized Merchant",
        address: "Rua X, 1",
        tax_identification: "11.222.333/0001-81",
        ...MERCHANT_COORDS,
      },
    });
    expect(blockedMerchantCreate.statusCode).toBe(403);
    expect(blockedMerchantCreate.json().code).toBe("USER_DEACTIVATED");
  });

  it("enforces AGENT/ADMIN RBAC and runs end-to-end merchant + anti-fraud audit HTTP workflow", async () => {
    const { adminToken } = await seedAndLoginAdmin();

    // Register & verify agent
    await app.inject({
      method: "POST",
      url: "/users",
      payload: {
        name: "Field Auditor",
        email: "auditor@fieldverify.local",
        document: "11144477735",
        password: "AgentPassword123",
      },
    });
    await app.inject({
      method: "PATCH",
      url: "/users/verify-email",
      payload: { token: ctx.tokensRepository.items[0].token },
    });

    const agentLogin = await app.inject({
      method: "POST",
      url: "/sessions",
      payload: {
        email: "auditor@fieldverify.local",
        password: "AgentPassword123",
      },
    });
    const agentToken = agentLogin.json().token as string;

    // Admin creates merchant
    const createMerchantRes = await app.inject({
      method: "POST",
      url: "/merchants",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: "Bistro Paulista Ltda",
        address: "Av Paulista, 1000",
        tax_identification: "11.222.333/0001-81",
        ...MERCHANT_COORDS,
      },
    });
    expect(createMerchantRes.statusCode).toBe(201);
    const merchantId = createMerchantRes.json().merchant.id as string;

    // Formatted CNPJ search works
    const searchMerchantRes = await app.inject({
      method: "GET",
      url: "/merchants?query=11.222.333/0001-81",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(searchMerchantRes.statusCode).toBe(200);
    expect(searchMerchantRes.json().totalCount).toBe(1);

    // Partial coordinate update blocked
    const badUpdateRes = await app.inject({
      method: "PATCH",
      url: `/merchants/${merchantId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { latitude: -23.56 },
    });
    expect(badUpdateRes.statusCode).toBe(400);

    // Agent searches nearby and gets merchant details
    const nearbyRes = await app.inject({
      method: "GET",
      url: `/merchants/nearby?latitude=${MERCHANT_COORDS.latitude}&longitude=${MERCHANT_COORDS.longitude}`,
      headers: { authorization: `Bearer ${agentToken}` },
    });
    expect(nearbyRes.statusCode).toBe(200);
    expect(nearbyRes.json().merchants).toHaveLength(1);

    const merchantDetailRes = await app.inject({
      method: "GET",
      url: `/merchants/${merchantId}`,
      headers: { authorization: `Bearer ${agentToken}` },
    });
    expect(merchantDetailRes.statusCode).toBe(200);

    // RBAC: ADMIN cannot perform field check-in or view agent history
    const adminCheckInRes = await app.inject({
      method: "POST",
      url: `/audits/check-in/${merchantId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: MERCHANT_COORDS,
    });
    expect(adminCheckInRes.statusCode).toBe(403);

    const adminHistoryRes = await app.inject({
      method: "GET",
      url: "/audits/history",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(adminHistoryRes.statusCode).toBe(403);

    // Agent checks in -> serializes PENDING status cleanly (201)
    const checkInRes = await app.inject({
      method: "POST",
      url: `/audits/check-in/${merchantId}`,
      headers: { authorization: `Bearer ${agentToken}` },
      payload: MERCHANT_COORDS,
    });
    expect(checkInRes.statusCode).toBe(201);
    expect(checkInRes.json().audit.status).toBe("PENDING");
    const auditId = checkInRes.json().audit.id as string;

    // Agent can request a single upload URL (e.g., retrying one failed photo)
    const singleUploadRes = await app.inject({
      method: "POST",
      url: `/audits/${auditId}/upload-url`,
      headers: { authorization: `Bearer ${agentToken}` },
      payload: {
        files: [{ fileName: "retry..photo.jpg", contentType: "image/jpeg" }],
      },
    });
    expect(singleUploadRes.statusCode).toBe(200);
    expect(singleUploadRes.json().uploads).toHaveLength(1);
    expect(singleUploadRes.json().uploads[0].objectKey).not.toContain("..");

    // Agent requests 3 pre-signed upload URLs
    const uploadRes = await app.inject({
      method: "POST",
      url: `/audits/${auditId}/upload-url`,
      headers: { authorization: `Bearer ${agentToken}` },
      payload: {
        files: [
          { fileName: "frontage.jpg", contentType: "image/jpeg" },
          { fileName: "interior.png", contentType: "image/png" },
          { fileName: "address-proof.webp", contentType: "image/webp" },
        ],
      },
    });
    expect(uploadRes.statusCode).toBe(200);
    expect(uploadRes.json().uploads).toHaveLength(3);

    const objectKeys = uploadRes
      .json()
      .uploads.map((u: { objectKey: string }) => u.objectKey);
    for (const key of objectKeys) {
      ctx.storageProvider.markUploaded(key);
    }

    // Backdate check_in_at by 22 minutes to satisfy minimum stay rule
    const storedAudit = (await ctx.auditsRepository.findById(auditId))!;
    storedAudit.check_in_at = new Date(Date.now() - 22 * 60 * 1000);
    await ctx.auditsRepository.save(storedAudit);

    // Agent submits audit -> serializes IN_REVIEW status + risk score cleanly (200)
    const submitRes = await app.inject({
      method: "PATCH",
      url: `/audits/${auditId}/submit`,
      headers: { authorization: `Bearer ${agentToken}` },
      payload: {
        photos: objectKeys,
        latitude: -23.5608, // ~68m GPS drift from check-in -> triggers HIGH_GPS_DRIFT
        longitude: MERCHANT_COORDS.longitude,
      },
    });
    expect(submitRes.statusCode).toBe(200);
    expect(submitRes.json().audit.status).toBe("IN_REVIEW");
    expect(submitRes.json().audit.risk_score).toBe(60); // 35 (GPS drift) + 25 (borderline stay no notes)
    expect(submitRes.json().audit.risk_flags).toEqual(
      expect.arrayContaining([
        "HIGH_GPS_DRIFT",
        "BORDERLINE_STAY_WITHOUT_NOTES",
      ]),
    );

    // Agent views own history (200) and cannot evaluate (403)
    const historyRes = await app.inject({
      method: "GET",
      url: "/audits/history",
      headers: { authorization: `Bearer ${agentToken}` },
    });
    expect(historyRes.statusCode).toBe(200);
    expect(historyRes.json().totalCount).toBe(1);

    const agentEvaluateRes = await app.inject({
      method: "PATCH",
      url: `/audits/${auditId}/evaluate`,
      headers: { authorization: `Bearer ${agentToken}` },
      payload: { status: "APPROVED" },
    });
    expect(agentEvaluateRes.statusCode).toBe(403);

    // Admin searches high-risk audits
    const searchAuditsRes = await app.inject({
      method: "GET",
      url: "/audits?status=IN_REVIEW&min_risk_score=50",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(searchAuditsRes.statusCode).toBe(200);
    expect(searchAuditsRes.json().totalCount).toBe(1);

    // Admin rejection without justification fails validation (400)
    const badEvalRes = await app.inject({
      method: "PATCH",
      url: `/audits/${auditId}/evaluate`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { status: "FRAUD_SUSPECT" },
    });
    expect(badEvalRes.statusCode).toBe(400);

    // Admin evaluates as FRAUD_SUSPECT
    const evalRes = await app.inject({
      method: "PATCH",
      url: `/audits/${auditId}/evaluate`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        status: "FRAUD_SUSPECT",
        supervisor_review:
          "GPS drift detected and facade does not match municipal records.",
      },
    });
    expect(evalRes.statusCode).toBe(200);
    expect(evalRes.json().audit.status).toBe("FRAUD_SUSPECT");

    // Admin overrides decision to APPROVED
    const overrideRes = await app.inject({
      method: "PATCH",
      url: `/audits/${auditId}/override`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        new_status: "APPROVED",
        justification:
          "Secondary video verification confirmed valid storefront.",
      },
    });
    expect(overrideRes.statusCode).toBe(200);
    expect(overrideRes.json().audit.status).toBe("APPROVED");

    // Audit details return temporary pre-signed read URLs + both immutable decision logs
    const detailsRes = await app.inject({
      method: "GET",
      url: `/audits/${auditId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(detailsRes.statusCode).toBe(200);
    expect(detailsRes.json().audit.photo_urls).toHaveLength(3);
    expect(detailsRes.json().audit.decision_logs).toHaveLength(2);
    expect(detailsRes.json().audit.decision_logs[0].new_status).toBe(
      "FRAUD_SUSPECT",
    );
    expect(detailsRes.json().audit.decision_logs[1].new_status).toBe(
      "APPROVED",
    );
  });
});
