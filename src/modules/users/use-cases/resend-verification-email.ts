import dayjs from "dayjs";
import { IMailProvider } from "~/infra/mail/mail-provider";
import { escapeHtml } from "~/shared/security/escape-html";
import { ITokensRepository } from "../repositories/tokens-repository";
import { IUsersRepository } from "../repositories/users-repository";

export class ResendVerificationEmailUseCase {
  constructor(
    private readonly usersRepository: IUsersRepository,
    private readonly tokensRepository: ITokensRepository,
    private readonly mailProvider: IMailProvider,
    private readonly appWebUrl: string,
  ) {}

  /**
   * Silent no-op for unknown, deactivated, or already-verified accounts to prevent user enumeration.
   */
  async execute({ email }: { email: string }): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.usersRepository.findByEmail(normalizedEmail);

    if (!user || !user.is_active || user.email_verified_at) {
      return;
    }

    await this.tokensRepository.deleteManyByUserAndType(
      user.id,
      "EMAIL_VERIFICATION",
    );

    const token = await this.tokensRepository.create({
      user_id: user.id,
      type: "EMAIL_VERIFICATION",
      expires_at: dayjs().add(24, "hours").toDate(),
    });

    const verifyLink = `${this.appWebUrl}/verify-email?token=${token.token}`;

    await this.mailProvider.sendMail({
      to: user.email,
      subject: "[FieldVerify] Verify your email address",
      body: `
        <div style="font-family: sans-serif; font-size: 16px; color: #111;">
          <h1>Hello, ${escapeHtml(user.name)}!</h1>
          <p>You requested a new email verification link for FieldVerify.</p>
          <p><a href="${verifyLink}">Verify my email</a></p>
          <p>This link expires in 24 hours. If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    });
  }
}
