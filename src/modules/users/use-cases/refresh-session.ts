import { User } from "@prisma/client";
import {
  InvalidRefreshTokenError,
  UserDeactivatedError,
} from "~/shared/errors/domain-errors";
import { IUsersRepository } from "../repositories/users-repository";

export class RefreshSessionUseCase {
  constructor(private readonly usersRepository: IUsersRepository) {}

  async execute({ userId }: { userId: string }): Promise<{ user: User }> {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new InvalidRefreshTokenError();
    }

    if (!user.is_active) {
      throw new UserDeactivatedError();
    }

    return { user };
  }
}
