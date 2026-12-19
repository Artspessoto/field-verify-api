import {
  AuditRiskContext,
  AuditRiskSignal,
  IAuditRiskRule,
} from "./audit-risk-rule";

const EXTENDED_STAY_THRESHOLD_MINUTES = 240; // 4 hours

export class ExtendedStayRiskRule implements IAuditRiskRule {
  evaluate(context: AuditRiskContext): AuditRiskSignal | null {
    if (context.stayDurationMinutes > EXTENDED_STAY_THRESHOLD_MINUTES) {
      return {
        flag: "EXTENDED_STAY_DURATION",
        weight: 20,
      };
    }

    return null;
  }
}
