import { IMailProvider, SendMailDTO } from "./mail-provider";

export class InMemoryMailProvider implements IMailProvider {
  public readonly sentMessages: SendMailDTO[] = [];

  async sendMail(data: SendMailDTO): Promise<void> {
    this.sentMessages.push(data);
  }
}
