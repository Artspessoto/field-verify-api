import { IHashProvider } from "~/infra/security/hash-provider";
import {
  InvalidTokenError,
  ResourceNotFoundError,
  TokenExpiredError,
  UserDeactivatedError,
} from "~/shared/errors/domain-errors";
import { ITokensRepository } from "../repositories/tokens-repository";
import { IUsersRepository } from "../repositories/users-repository";

export interface ResetPasswordInput {
  tokenString: string;
  password: string;
}

export class ResetPasswordUseCase {
  constructor(
    private readonly usersRepository: IUsersRepository,
    private readonly tokensRepository: ITokensRepository,
    private readonly hashProvider: IHashProvider,
  ) {}

  async execute({ tokenString, password }: ResetPasswordInput): Promise<void> {
    const token = await this.tokensRepository.findByToken(tokenString);

    if (!token || token.type !== "PASSWORD_RESET") {
      throw new InvalidTokenError();
    }

    if (new Date() > token.expires_at) {
      await this.tokensRepository.delete(token.id);
      throw new TokenExpiredError();
    }

    const user = await this.usersRepository.findById(token.user_id);

    if (!user) {
      throw new ResourceNotFoundError();
    }

    if (!user.is_active) {
      throw new UserDeactivatedError();
    }

    const passwordHash = await this.hashProvider.hash(password);
    await this.tokensRepository.completePasswordReset(user.id, passwordHash);
  }
}
