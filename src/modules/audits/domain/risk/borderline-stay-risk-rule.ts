import {
  AuditRiskContext,
  AuditRiskSignal,
  IAuditRiskRule,
} from "./audit-risk-rule";

const BORDERLINE_STAY_MAX_MINUTES = 23;

export class BorderlineStayRiskRule implements IAuditRiskRule {
  evaluate(context: AuditRiskContext): AuditRiskSignal | null {
    const hasNoNotes = !context.notes || context.notes.trim().length === 0;
    if (
      context.stayDurationMinutes <= BORDERLINE_STAY_MAX_MINUTES &&
      hasNoNotes
    ) {
      return {
        flag: "BORDERLINE_STAY_WITHOUT_NOTES",
        weight: 25,
      };
    }

    return null;
  }
}
