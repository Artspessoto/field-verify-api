import { Audit, AuditDecisionLog, AuditStatus, Prisma } from "@prisma/client";

export interface RecordAuditDecisionInput {
  audit: Audit;
  actorId: string;
  previousStatus: AuditStatus;
  newStatus: AuditStatus;
  reason: string | null;
}

/**
 * ISP: Narrow read-only port for fraud risk rules that inspect merchant history.
 */
export interface IMerchantRiskHistoryReader {
  countNegativeAuditsByMerchant(merchantId: string): Promise<number>;
}

export interface SearchAuditsFilter {
  page: number;
  status?: AuditStatus;
  minRiskScore?: number;
}

export interface IAuditsRepository extends IMerchantRiskHistoryReader {
  create(data: Prisma.AuditUncheckedCreateInput): Promise<Audit>;
  save(audit: Audit): Promise<Audit>;
  findById(id: string): Promise<Audit | null>;
  findMany(filter: SearchAuditsFilter): Promise<Audit[]>;
  countMany(filter: Omit<SearchAuditsFilter, "page">): Promise<number>;
  findManyByUserId(userId: string, page: number): Promise<Audit[]>;
  countManyByUserId(userId: string): Promise<number>;
  findPendingByUserId(userId: string): Promise<Audit | null>;
  findByAgentAndMerchantOnDate(
    userId: string,
    merchantId: string,
    date: Date,
  ): Promise<Audit | null>;
  recordDecisionAtomically(input: RecordAuditDecisionInput): Promise<{
    audit: Audit;
    decisionLog: AuditDecisionLog;
  }>;
  findDecisionLogsByAuditId(auditId: string): Promise<AuditDecisionLog[]>;
}
