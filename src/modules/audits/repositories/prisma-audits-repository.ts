import { Audit, AuditDecisionLog, Prisma } from "@prisma/client";
import { prisma } from "~/infra/database/prisma";
import {
  IAuditsRepository,
  RecordAuditDecisionInput,
  SearchAuditsFilter,
} from "./audits-repository";
import {
  AUDIT_TO_MERCHANT_STATUS,
  DecisionStatus,
} from "../domain/audit-state-machine";

function getUtcDayBounds(date: Date): { start: Date; end: Date } {
  const start = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      0,
      0,
      0,
      0,
    ),
  );
  const end = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      23,
      59,
      59,
      999,
    ),
  );

  return { start, end };
}

export class PrismaAuditsRepository implements IAuditsRepository {
  async create(data: Prisma.AuditUncheckedCreateInput): Promise<Audit> {
    return prisma.audit.create({ data });
  }

  async save(audit: Audit): Promise<Audit> {
    return prisma.audit.update({
      where: { id: audit.id },
      data: {
        status: audit.status,
        check_out_at: audit.check_out_at,
        validated_at: audit.validated_at,
        check_out_lat: audit.check_out_lat,
        check_out_long: audit.check_out_long,
        supervisor_id: audit.supervisor_id,
        notes: audit.notes,
        supervisor_review: audit.supervisor_review,
        photos: audit.photos,
        risk_score: audit.risk_score,
        risk_flags: audit.risk_flags,
      },
    });
  }

  async findById(id: string): Promise<Audit | null> {
    return prisma.audit.findUnique({ where: { id } });
  }

  async findMany({
    page,
    status,
    minRiskScore,
  }: SearchAuditsFilter): Promise<Audit[]> {
    return prisma.audit.findMany({
      where: this.buildWhere({ status, minRiskScore }),
      take: 20,
      skip: (page - 1) * 20,
      orderBy:
        minRiskScore !== undefined
          ? [{ risk_score: "desc" }, { check_in_at: "desc" }]
          : [{ check_in_at: "desc" }],
    });
  }

  async countMany(filter: Omit<SearchAuditsFilter, "page">): Promise<number> {
    return prisma.audit.count({
      where: this.buildWhere(filter),
    });
  }

  async findManyByUserId(userId: string, page: number): Promise<Audit[]> {
    return prisma.audit.findMany({
      where: { user_id: userId },
      take: 20,
      skip: (page - 1) * 20,
      orderBy: { check_in_at: "desc" },
    });
  }

  async countManyByUserId(userId: string): Promise<number> {
    return prisma.audit.count({ where: { user_id: userId } });
  }

  async findPendingByUserId(userId: string): Promise<Audit | null> {
    return prisma.audit.findFirst({
      where: { user_id: userId, status: "PENDING" },
    });
  }

  async findByAgentAndMerchantOnDate(
    userId: string,
    merchantId: string,
    date: Date,
  ): Promise<Audit | null> {
    const { start, end } = getUtcDayBounds(date);

    return prisma.audit.findFirst({
      where: {
        user_id: userId,
        merchant_id: merchantId,
        check_in_at: {
          gte: start,
          lte: end,
        },
      },
    });
  }

  async countNegativeAuditsByMerchant(merchantId: string): Promise<number> {
    return prisma.audit.count({
      where: {
        merchant_id: merchantId,
        status: { in: ["REJECTED", "FRAUD_SUSPECT"] },
      },
    });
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
    const [updatedAudit, decisionLog] = await prisma.$transaction([
      prisma.audit.update({
        where: { id: audit.id },
        data: {
          status: audit.status,
          supervisor_id: audit.supervisor_id,
          supervisor_review: audit.supervisor_review,
          validated_at: audit.validated_at,
        },
      }),
      prisma.auditDecisionLog.create({
        data: {
          audit_id: audit.id,
          actor_id: actorId,
          previous_status: previousStatus,
          new_status: newStatus,
          reason,
        },
      }),
      prisma.merchant.update({
        where: { id: audit.merchant_id },
        data: {
          verification_status:
            AUDIT_TO_MERCHANT_STATUS[newStatus as DecisionStatus],
          verified_at: newStatus === "APPROVED" ? new Date() : null,
          last_decision_audit_id: audit.id,
        },
      }),
    ]);

    return { audit: updatedAudit, decisionLog };
  }

  async findDecisionLogsByAuditId(
    auditId: string,
  ): Promise<AuditDecisionLog[]> {
    return prisma.auditDecisionLog.findMany({
      where: { audit_id: auditId },
      orderBy: { created_at: "asc" },
    });
  }

  private buildWhere({
    status,
    minRiskScore,
  }: Omit<SearchAuditsFilter, "page">): Prisma.AuditWhereInput {
    return {
      status,
      risk_score:
        minRiskScore !== undefined ? { gte: minRiskScore } : undefined,
    };
  }
}
