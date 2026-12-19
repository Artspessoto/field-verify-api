import { getDistanceBetweenCoordinates } from "~/shared/geo/get-distance-between-coordinates";
import {
  AuditRiskContext,
  AuditRiskSignal,
  IAuditRiskRule,
} from "./audit-risk-rule";

const DRIFT_THRESHOLD_KM = 0.05; //50m

export class GpsDriftRiskRule implements IAuditRiskRule {
  evaluate(context: AuditRiskContext): AuditRiskSignal | null {
    const driftKm = getDistanceBetweenCoordinates(
      context.checkInCoords,
      context.checkOutCoords,
    );

    if (driftKm > DRIFT_THRESHOLD_KM) {
      return {
        flag: "HIGH_GPS_DRIFT",
        weight: 35,
      };
    }

    return null;
  }
}
