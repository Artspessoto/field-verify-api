import { IStorageProvider } from "~/infra/storage/storage-provider";
import { IMerchantsRepository } from "~/modules/merchants/repositories/merchants-repository";
import { IUsersRepository } from "~/modules/users/repositories/users-repository";
import { AuditRiskAnalyzer } from "./domain/risk/audit-risk-analyzer";
import { BorderlineStayRiskRule } from "./domain/risk/borderline-stay-risk-rule";
import { ExtendedStayRiskRule } from "./domain/risk/extended-stay-risk-rule";
import { GpsDriftRiskRule } from "./domain/risk/gps-drift-risk-rule";
import { MerchantHistoryRiskRule } from "./domain/risk/merchant-history-risk-rule";
import { IAuditsRepository } from "./repositories/audits-repository";
import { CheckInUseCase } from "./use-cases/check-in";
import { EvaluateAuditUseCase } from "./use-cases/evaluate-audit";
import { FetchAgentAuditsHistoryUseCase } from "./use-cases/fetch-agent-audits-history";
import { GenerateUploadUrlsUseCase } from "./use-cases/generate-upload-urls";
import { GetAuditDetailsUseCase } from "./use-cases/get-audit-details";
import { OverrideAuditDecisionUseCase } from "./use-cases/override-audit-decision";
import { SearchAuditsUseCase } from "./use-cases/search-audits";
import { SubmitAuditUseCase } from "./use-cases/submit-audit";

export interface AuditsModuleDeps {
  auditsRepository: IAuditsRepository;
  merchantsRepository: IMerchantsRepository;
  usersRepository: IUsersRepository;
  storageProvider: IStorageProvider;
}

export function createAuditsModule(deps: AuditsModuleDeps) {
  const riskAnalyzer = new AuditRiskAnalyzer([
    new GpsDriftRiskRule(),
    new BorderlineStayRiskRule(),
    new ExtendedStayRiskRule(),
    new MerchantHistoryRiskRule(deps.auditsRepository),
  ]);

  return {
    riskAnalyzer,
    checkIn: new CheckInUseCase(
      deps.auditsRepository,
      deps.merchantsRepository,
      deps.usersRepository,
    ),
    generateUploadUrls: new GenerateUploadUrlsUseCase(
      deps.auditsRepository,
      deps.usersRepository,
      deps.storageProvider,
    ),
    submitAudit: new SubmitAuditUseCase(
      deps.auditsRepository,
      deps.usersRepository,
      deps.merchantsRepository,
      deps.storageProvider,
      riskAnalyzer,
    ),
    getAuditDetails: new GetAuditDetailsUseCase(
      deps.auditsRepository,
      deps.storageProvider,
    ),
    fetchAgentHistory: new FetchAgentAuditsHistoryUseCase(
      deps.auditsRepository,
    ),
    searchAudits: new SearchAuditsUseCase(deps.auditsRepository),
    evaluateAudit: new EvaluateAuditUseCase(
      deps.auditsRepository,
      deps.merchantsRepository,
      deps.usersRepository,
    ),
    overrideAuditDecision: new OverrideAuditDecisionUseCase(
      deps.auditsRepository,
      deps.merchantsRepository,
      deps.usersRepository,
    ),
  };
}

export type AuditsModule = ReturnType<typeof createAuditsModule>;
