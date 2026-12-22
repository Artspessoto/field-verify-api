import nodemailer, { Transporter } from "nodemailer";
import { IMailProvider, SendMailDTO } from "./mail-provider";

export interface SmtpMailConfig {
  host?: string;
  port?: number;
  user?: string;
  pass?: string;
  from: string;
  nodeEnv: "dev" | "test" | "production";
}

export class NodemailerMailProvider implements IMailProvider {
  private client: Transporter | null = null;
  private initPromise: Promise<Transporter> | null = null;

  constructor(private readonly config: SmtpMailConfig) {}

  private async getClient(): Promise<Transporter> {
    if (this.client) {
      return this.client;
    }

    if (!this.initPromise) {
      this.initPromise = this.createTransporter().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }

    this.client = await this.initPromise;
    return this.client;
  }

  private async createTransporter(): Promise<Transporter> {
    if (this.config.host && this.config.port) {
      return nodemailer.createTransport({
        host: this.config.host,
        port: this.config.port,
        secure: this.config.port === 465,
        auth:
          this.config.user && this.config.pass
            ? { user: this.config.user, pass: this.config.pass }
            : undefined,
      });
    }

    if (this.config.nodeEnv === "production") {
      throw new Error(
        "SMTP_HOST and SMTP_PORT must be configured in production.",
      );
    }

    const testAccount = await nodemailer.createTestAccount();
    return nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
  }

  async sendMail({ to, subject, body }: SendMailDTO): Promise<void> {
    const client = await this.getClient();

    await client.sendMail({
      from: this.config.from,
      to,
      subject,
      html: body,
    });
  }
}
