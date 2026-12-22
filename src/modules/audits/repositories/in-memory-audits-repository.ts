import { Audit, AuditDecisionLog, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { InMemoryMerchantsRepository } from "~/modules/merchants/repositories/in-memory-merchants-repository";
import {
  AUDIT_TO_MERCHANT_STATUS,
  DecisionStatus,
} from "../domain/audit-state-machine";
import {
  IAuditsRepository,
  RecordAuditDecisionInput,
  SearchAuditsFilter,
} from "./audits-repository";

function isSameUtcDate(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

export class InMemoryAuditsRepository implements IAuditsRepository {
  public items: Audit[] = [];
  public decisionLogs: AuditDecisionLog[] = [];

  constructor(
    private readonly merchantsRepository?: InMemoryMerchantsRepository,
  ) {}

  async create(data: Prisma.AuditUncheckedCreateInput): Promise<Audit> {
    const now = new Date();
    const photos = Array.isArray(data.photos) ? [...data.photos] : [];
    const riskFlags = Array.isArray(data.risk_flags)
      ? [...data.risk_flags]
      : [];

    const audit: Audit = {
      id: data.id ?? randomUUID(),
      status: data.status ?? "PENDING",
      check_in_at: data.check_in_at ? new Date(data.check_in_at) : now,
      check_out_at: data.check_out_at ? new Date(data.check_out_at) : null,
      validated_at: data.validated_at ? new Date(data.validated_at) : null,
      updated_at: now,
      check_in_lat: data.check_in_lat,
      check_in_long: data.check_in_long,
      merchant_lat: data.merchant_lat,
      merchant_long: data.merchant_long,
      check_out_lat: data.check_out_lat ?? null,
      check_out_long: data.check_out_long ?? null,
      user_id: data.user_id,
      supervisor_id: data.supervisor_id ?? null,
      merchant_id: data.merchant_id,
      notes: data.notes ?? null,
      supervisor_review: data.supervisor_review ?? null,
      photos,
      risk_score: data.risk_score ?? 0,
      risk_flags: riskFlags,
    };

    this.items.push(audit);
    return audit;
  }

  async save(audit: Audit): Promise<Audit> {
    const index = this.items.findIndex((item) => item.id === audit.id);
    if (index >= 0) {
      this.items[index] = { ...audit, updated_at: new Date() };
      return this.items[index];
    }
    return audit;
  }

  async findById(id: string): Promise<Audit | null> {
    return this.items.find((item) => item.id === id) ?? null;
  }

  async findMany({
    page,
    status,
    minRiskScore,
  }: SearchAuditsFilter): Promise<Audit[]> {
    const filtered = this.items
      .filter((item) => {
        if (status && item.status !== status) return false;
        if (minRiskScore !== undefined && item.risk_score < minRiskScore) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (minRiskScore !== undefined && b.risk_score !== a.risk_score) {
          return b.risk_score - a.risk_score;
        }
        return b.check_in_at.getTime() - a.check_in_at.getTime();
      });

    return filtered.slice((page - 1) * 20, page * 20);
  }

  async countMany({
    status,
    minRiskScore,
  }: Omit<SearchAuditsFilter, "page">): Promise<number> {
    return this.items.filter((item) => {
      if (status && item.status !== status) return false;
      if (minRiskScore !== undefined && item.risk_score < minRiskScore) {
        return false;
      }
      return true;
    }).length;
  }

  async findManyByUserId(userId: string, page: number): Promise<Audit[]> {
    return this.items
      .filter((item) => item.user_id === userId)
      .sort((a, b) => b.check_in_at.getTime() - a.check_in_at.getTime())
      .slice((page - 1) * 20, page * 20);
  }

  async countManyByUserId(userId: string): Promise<number> {
    return this.items.filter((item) => item.user_id === userId).length;
  }

  async findPendingByUserId(userId: string): Promise<Audit | null> {
    return (
      this.items.find(
        (item) => item.user_id === userId && item.status === "PENDING",
      ) ?? null
    );
  }

  async findByAgentAndMerchantOnDate(
    userId: string,
    merchantId: string,
    date: Date,
  ): Promise<Audit | null> {
    return (
      this.items.find(
        (item) =>
          item.user_id === userId &&
          item.merchant_id === merchantId &&
          isSameUtcDate(item.check_in_at, date),
      ) ?? null
    );
  }

  async countNegativeAuditsByMerchant(merchantId: string): Promise<number> {
    return this.items.filter(
      (item) =>
        item.merchant_id === merchantId &&
        (item.status === "REJECTED" || item.status === "FRAUD_SUSPECT"),
    ).length;
  }

  async recordDecisionAtomically({
    audit,
    actorId,
    previousStatus,
    newStatus,
    reason,
  }: RecordAuditDecisionInput): Promise<{
    audit: Audit;
    decisionLog: AuditDecisionLog;
  }> {
    const updatedAudit = await this.save(audit);
    const decisionLog: AuditDecisionLog = {
      id: randomUUID(),
      audit_id: audit.id,
      actor_id: actorId,
      previous_status: previousStatus,
      new_status: newStatus,
      reason,
      created_at: new Date(),
    };
    this.decisionLogs.push(decisionLog);

    if (this.merchantsRepository) {
      const merchant = await this.merchantsRepository.findById(
        audit.merchant_id,
      );
      if (merchant) {
        merchant.verification_status =
          AUDIT_TO_MERCHANT_STATUS[newStatus as DecisionStatus];
        merchant.verified_at = newStatus === "APPROVED" ? new Date() : null;
        merchant.last_decision_audit_id = audit.id;
        await this.merchantsRepository.save(merchant);
      }
    }

    return { audit: updatedAudit, decisionLog };
  }

  async findDecisionLogsByAuditId(
    auditId: string,
  ): Promise<AuditDecisionLog[]> {
    return this.decisionLogs
      .filter((log) => log.audit_id === auditId)
      .sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
  }
}
