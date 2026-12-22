import { User } from "@prisma/client";
import dayjs from "dayjs";
import { IMailProvider } from "~/infra/mail/mail-provider";
import { IPiiCipherProvider } from "~/infra/security/pii-cipher-provider";
import {
  DocumentAlreadyInUseError,
  ResourceNotFoundError,
  UserAlreadyExistsError,
} from "~/shared/errors/domain-errors";
import { escapeHtml } from "~/shared/security/escape-html";
import { ITokensRepository } from "../repositories/tokens-repository";
import { IUsersRepository } from "../repositories/users-repository";

export interface UpdateUserProfileInput {
  userId: string;
  name?: string;
  email?: string;
  document?: string;
}

export class UpdateUserProfileUseCase {
  constructor(
    private readonly usersRepository: IUsersRepository,
    private readonly tokensRepository: ITokensRepository,
    private readonly piiCipher: IPiiCipherProvider,
    private readonly mailProvider: IMailProvider,
    private readonly appWebUrl: string,
  ) {}

  async execute({
    userId,
    name,
    email,
    document,
  }: UpdateUserProfileInput): Promise<{ user: User }> {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new ResourceNotFoundError();
    }

    if (name !== undefined) {
      user.name = name.trim();
    }

    let emailChanged = false;
    if (email !== undefined) {
      const normalizedEmail = email.trim().toLowerCase();
      if (normalizedEmail !== user.email) {
        const userWithSameEmail =
          await this.usersRepository.findByEmail(normalizedEmail);
        if (userWithSameEmail) {
          throw new UserAlreadyExistsError();
        }
        user.email = normalizedEmail;
        user.email_verified_at = null;
        emailChanged = true;
      }
    }

    if (document !== undefined) {
      const cleanDocument = document.replace(/\D/g, "");
      const documentHash = this.piiCipher.blindIndex(cleanDocument);

      if (documentHash !== user.document_hash) {
        const userWithSameDocument =
          await this.usersRepository.findByDocumentHash(documentHash);
        if (userWithSameDocument) {
          throw new DocumentAlreadyInUseError();
        }
        user.document = this.piiCipher.encrypt(cleanDocument);
        user.document_hash = documentHash;
      }
    }

    const updatedUser = await this.usersRepository.save(user);

    if (emailChanged) {
      await this.tokensRepository.deleteManyByUserAndType(
        updatedUser.id,
        "EMAIL_VERIFICATION",
      );

      const token = await this.tokensRepository.create({
        user_id: updatedUser.id,
        type: "EMAIL_VERIFICATION",
        expires_at: dayjs().add(24, "hours").toDate(),
      });

      const verifyLink = `${this.appWebUrl}/verify-email?token=${token.token}`;
      await this.mailProvider.sendMail({
        to: updatedUser.email,
        subject: "[FieldVerify] Confirm your new email address",
        body: `
          <div style="font-family: sans-serif; font-size: 16px; color: #111;">
            <h1>Hello, ${escapeHtml(updatedUser.name)}!</h1>
            <p>Your account email was updated. Please confirm your new address:</p>
            <p><a href="${verifyLink}">Verify my email</a></p>
            <p>This link expires in 24 hours.</p>
          </div>
        `,
      });
    }

    return { user: updatedUser };
  }
}
