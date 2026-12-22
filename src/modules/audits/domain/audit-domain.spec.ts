import { describe, expect, it } from "vitest";
import { InMemoryAuditsRepository } from "../repositories/in-memory-audits-repository";
import { AuditRiskAnalyzer } from "./risk/audit-risk-analyzer";
import { AuditRiskContext, IAuditRiskRule } from "./risk/audit-risk-rule";
import { BorderlineStayRiskRule } from "./risk/borderline-stay-risk-rule";
import { ExtendedStayRiskRule } from "./risk/extended-stay-risk-rule";
import { GpsDriftRiskRule } from "./risk/gps-drift-risk-rule";
import { MerchantHistoryRiskRule } from "./risk/merchant-history-risk-rule";

describe("AuditRiskAnalyzer (OCP Strategy Engine)", () => {
  const baseContext: AuditRiskContext = {
    auditId: "audit-1",
    merchantId: "merchant-1",
    checkInCoords: { latitude: -23.561414, longitude: -46.655881 },
    checkOutCoords: { latitude: -23.561414, longitude: -46.655881 },
    stayDurationMinutes: 35,
    notes: "Merchant open, signage verified, POS terminal active.",
    evidenceCount: 3,
  };

  it("returns zero risk score when no heuristic rule triggers", async () => {
    const auditsRepo = new InMemoryAuditsRepository();
    const analyzer = new AuditRiskAnalyzer([
      new GpsDriftRiskRule(),
      new BorderlineStayRiskRule(),
      new ExtendedStayRiskRule(),
      new MerchantHistoryRiskRule(auditsRepo),
    ]);

    const result = await analyzer.analyze(baseContext);
    expect(result).toEqual({ riskScore: 0, riskFlags: [] });
  });

  it("flags GPS drift, borderline stay without notes, and merchant prior rejection/fraud", async () => {
    const auditsRepo = new InMemoryAuditsRepository();
    await auditsRepo.create({
      merchant_id: "merchant-1",
      user_id: "other-agent",
      check_in_lat: -23.561414,
      check_in_long: -46.655881,
      merchant_lat: -23.561414,
      merchant_long: -46.655881,
      status: "FRAUD_SUSPECT",
    });

    const analyzer = new AuditRiskAnalyzer([
      new GpsDriftRiskRule(),
      new BorderlineStayRiskRule(),
      new ExtendedStayRiskRule(),
      new MerchantHistoryRiskRule(auditsRepo),
    ]);

    const result = await analyzer.analyze({
      ...baseContext,
      // ~78 meters north of check-in (> 50m drift threshold)
      checkOutCoords: { latitude: -23.560714, longitude: -46.655881 },
      stayDurationMinutes: 21,
      notes: null,
    });

    expect(result.riskScore).toBe(100); // 35 + 25 + 40
    expect(result.riskFlags).toEqual(
      expect.arrayContaining([
        "HIGH_GPS_DRIFT",
        "BORDERLINE_STAY_WITHOUT_NOTES",
        "MERCHANT_PRIOR_NEGATIVE_HISTORY",
      ]),
    );
  });

  it("supports registering custom risk rules without modifying the analyzer and caps score at 100", async () => {
    const customRule: IAuditRiskRule = {
      evaluate: () => ({ flag: "CUSTOM_SIGNAL", weight: 90 }),
    };

    const analyzer = new AuditRiskAnalyzer([
      new ExtendedStayRiskRule(),
      customRule,
    ]);

    const result = await analyzer.analyze({
      ...baseContext,
      stayDurationMinutes: 300,
    });

    expect(result.riskScore).toBe(100);
    expect(result.riskFlags).toEqual([
      "EXTENDED_STAY_DURATION",
      "CUSTOM_SIGNAL",
    ]);
  });
});
