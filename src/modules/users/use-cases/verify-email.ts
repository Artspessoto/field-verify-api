import {
  InvalidTokenError,
  ResourceNotFoundError,
  TokenExpiredError,
  UserDeactivatedError,
} from "~/shared/errors/domain-errors";
import { ITokensRepository } from "../repositories/tokens-repository";
import { IUsersRepository } from "../repositories/users-repository";

export class VerifyEmailUseCase {
  constructor(
    private readonly usersRepository: IUsersRepository,
    private readonly tokensRepository: ITokensRepository,
  ) {}

  async execute({ tokenString }: { tokenString: string }): Promise<void> {
    const token = await this.tokensRepository.findByToken(tokenString);

    if (!token || token.type !== "EMAIL_VERIFICATION") {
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

    await this.tokensRepository.completeEmailVerification(user.id, new Date());
  }
}
