import { User } from "@prisma/client";
import dayjs from "dayjs";
import { IMailProvider } from "~/infra/mail/mail-provider";
import { IHashProvider } from "~/infra/security/hash-provider";
import { IPiiCipherProvider } from "~/infra/security/pii-cipher-provider";
import {
  DocumentAlreadyInUseError,
  UserAlreadyExistsError,
} from "~/shared/errors/domain-errors";
import { escapeHtml } from "~/shared/security/escape-html";
import { ITokensRepository } from "../repositories/tokens-repository";
import { IUsersRepository } from "../repositories/users-repository";

export interface RegisterUserInput {
  name: string;
  email: string;
  document: string;
  password: string;
}

export class RegisterUserUseCase {
  constructor(
    private readonly usersRepository: IUsersRepository,
    private readonly tokensRepository: ITokensRepository,
    private readonly hashProvider: IHashProvider,
    private readonly piiCipher: IPiiCipherProvider,
    private readonly mailProvider: IMailProvider,
    private readonly appWebUrl: string,
  ) {}

  async execute({
    name,
    email,
    document,
    password,
  }: RegisterUserInput): Promise<{ user: User }> {
    const normalizedEmail = email.trim().toLowerCase();
    const existingByEmail =
      await this.usersRepository.findByEmail(normalizedEmail);
    if (existingByEmail) {
      throw new UserAlreadyExistsError();
    }

    const cleanDocument = document.replace(/\D/g, "");
    const documentHash = this.piiCipher.blindIndex(cleanDocument);

    const existingByDocument =
      await this.usersRepository.findByDocumentHash(documentHash);
    if (existingByDocument) {
      throw new DocumentAlreadyInUseError();
    }

    const encryptedDocument = this.piiCipher.encrypt(cleanDocument);
    const passwordHash = await this.hashProvider.hash(password);

    const user = await this.usersRepository.create({
      name: name.trim(),
      email: normalizedEmail,
      document: encryptedDocument,
      document_hash: documentHash,
      password_hash: passwordHash,
      role: "AGENT",
    });

    const token = await this.tokensRepository.create({
      user_id: user.id,
      type: "EMAIL_VERIFICATION",
      expires_at: dayjs().add(24, "hours").toDate(),
    });

    const verifyLink = `${this.appWebUrl}/verify-email?token=${token.token}`;

    await this.mailProvider.sendMail({
      to: user.email,
      subject: "[FieldVerify] Welcome! Verify your email",
      body: `
        <div style="font-family: sans-serif; font-size: 16px; color: #111;">
          <h1>Hello, ${escapeHtml(user.name)}!</h1>
          <p>Your FieldVerify account has been created.</p>
          <p>To start performing audits, please confirm your email:</p>
          <p><a href="${verifyLink}">Verify my email</a></p>
          <p>This link expires in 24 hours. If you did not create this account, you can safely ignore this email.</p>
        </div>
      `,
    });

    return { user };
  }
}
