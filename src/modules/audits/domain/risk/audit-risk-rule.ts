import { Coordinate } from "~/shared/geo/get-distance-between-coordinates";

export interface AuditRiskContext {
  auditId: string;
  merchantId: string;
  checkInCoords: Coordinate;
  checkOutCoords: Coordinate;
  stayDurationMinutes: number;
  notes: string | null;
  evidenceCount: number;
}

export interface AuditRiskSignal {
  flag: string;
  weight: number;
}

/**
 * OCP: New fraud heuristics can be registered by implementing this interface
 * without modifying SubmitAuditUseCase or AuditRiskAnalyzer.
 */
export interface IAuditRiskRule {
  evaluate(
    context: AuditRiskContext,
  ): Promise<AuditRiskSignal | null> | AuditRiskSignal | null;
}
