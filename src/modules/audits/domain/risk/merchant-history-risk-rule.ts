import { IMerchantRiskHistoryReader } from "../../repositories/audits-repository";
import {
  AuditRiskContext,
  AuditRiskSignal,
  IAuditRiskRule,
} from "./audit-risk-rule";

export class MerchantHistoryRiskRule implements IAuditRiskRule {
  constructor(
    private readonly merchantRiskHistoryReader: IMerchantRiskHistoryReader,
  ) {}

  async evaluate(context: AuditRiskContext): Promise<AuditRiskSignal | null> {
    const negativeCount =
      await this.merchantRiskHistoryReader.countNegativeAuditsByMerchant(
        context.merchantId,
      );

    if (negativeCount > 0) {
      return {
        flag: "MERCHANT_PRIOR_NEGATIVE_HISTORY",
        weight: 40,
      };
    }

    return null;
  }
}
