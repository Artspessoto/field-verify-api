import { AuditRiskContext, IAuditRiskRule } from "./audit-risk-rule";

export interface AuditRiskAssessment {
  riskScore: number;
  riskFlags: string[];
}

export class AuditRiskAnalyzer {
  constructor(private readonly rules: IAuditRiskRule[]) {}

  async analyze(context: AuditRiskContext): Promise<AuditRiskAssessment> {
    const signals = await Promise.all(
      this.rules.map((rule) => rule.evaluate(context)),
    );

    const activeSignals = signals.filter(
      (signal): signal is NonNullable<typeof signal> => signal !== null,
    );

    const rawScore = activeSignals.reduce(
      (sum, signal) => sum + signal.weight,
      0,
    );

    return {
      riskScore: Math.min(100, rawScore),
      riskFlags: activeSignals.map((signal) => signal.flag),
    };
  }
}
