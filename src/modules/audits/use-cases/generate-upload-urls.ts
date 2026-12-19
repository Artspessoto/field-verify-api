import {
  GeneratedUploadUrl,
  IUploadUrlSigner,
} from "~/infra/storage/storage-provider";
import { IUsersRepository } from "~/modules/users/repositories/users-repository";
import {
  ResourceNotFoundError,
  UserDeactivatedError,
  UserEmailNotVerifiedError,
} from "~/shared/errors/domain-errors";
import { assertAgentOwnsPendingAudit } from "../domain/audit-state-machine";
import { IAuditsRepository } from "../repositories/audits-repository";

export interface UploadFileMetadata {
  fileName: string;
  contentType: string;
}

export interface GenerateUploadUrlsInput {
  userId: string;
  auditId: string;
  files: UploadFileMetadata[];
}

export class GenerateUploadUrlsUseCase {
  constructor(
    private readonly auditsRepository: IAuditsRepository,
    private readonly usersRepository: IUsersRepository,
    private readonly uploadUrlSigner: IUploadUrlSigner,
  ) {}

  async execute({
    userId,
    auditId,
    files,
  }: GenerateUploadUrlsInput): Promise<{ uploads: GeneratedUploadUrl[] }> {
    const [user, audit] = await Promise.all([
      this.usersRepository.findById(userId),
      this.auditsRepository.findById(auditId),
    ]);

    if (!user || !audit) {
      throw new ResourceNotFoundError();
    }

    if (!user.is_active) {
      throw new UserDeactivatedError();
    }

    if (!user.email_verified_at) {
      throw new UserEmailNotVerifiedError();
    }

    assertAgentOwnsPendingAudit(audit, userId, "upload");

    const uploads = await Promise.all(
      files.map((file) =>
        this.uploadUrlSigner.generateUploadUrl({
          fileName: file.fileName,
          contentType: file.contentType,
          auditId,
        }),
      ),
    );

    return { uploads };
  }
}
