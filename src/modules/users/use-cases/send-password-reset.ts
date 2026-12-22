import dayjs from "dayjs";
import { IMailProvider } from "~/infra/mail/mail-provider";
import { escapeHtml } from "~/shared/security/escape-html";
import { ITokensRepository } from "../repositories/tokens-repository";
import { IUsersRepository } from "../repositories/users-repository";

export class SendPasswordResetUseCase {
  constructor(
    private readonly usersRepository: IUsersRepository,
    private readonly tokensRepository: ITokensRepository,
    private readonly mailProvider: IMailProvider,
    private readonly appWebUrl: string,
  ) {}

  /**
   * Silent no-op for unknown or deactivated emails to prevent account enumeration.
   */
  async execute({ email }: { email: string }): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.usersRepository.findByEmail(normalizedEmail);

    if (!user || !user.is_active) {
      return;
    }

    await this.tokensRepository.deleteManyByUserAndType(
      user.id,
      "PASSWORD_RESET",
    );

    const token = await this.tokensRepository.create({
      user_id: user.id,
      type: "PASSWORD_RESET",
      expires_at: dayjs().add(2, "hours").toDate(),
    });

    const resetLink = `${this.appWebUrl}/reset-password?token=${token.token}`;

    await this.mailProvider.sendMail({
      to: user.email,
      subject: "[FieldVerify] Password Reset",
      body: `
        <div style="font-family: sans-serif; font-size: 16px; color: #111;">
          <h1>Hello, ${escapeHtml(user.name)}</h1>
          <p>You requested a password reset for FieldVerify.</p>
          <p>Click the link below to reset your password:</p>
          <p><a href="${resetLink}">Reset my password</a></p>
          <p>This link expires in 2 hours. If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    });
  }
}
