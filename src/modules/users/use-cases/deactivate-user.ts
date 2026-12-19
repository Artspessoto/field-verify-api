import { User } from "@prisma/client";
import {
  CannotDeactivateSelfError,
  ResourceNotFoundError,
} from "~/shared/errors/domain-errors";
import { IUsersRepository } from "../repositories/users-repository";

export interface DeactivateUserInput {
  actorId: string;
  targetUserId: string;
}

export class DeactivateUserUseCase {
  constructor(private readonly usersRepository: IUsersRepository) {}

  async execute({
    actorId,
    targetUserId,
  }: DeactivateUserInput): Promise<{ user: User }> {
    if (actorId === targetUserId) {
      throw new CannotDeactivateSelfError();
    }

    const user = await this.usersRepository.findById(targetUserId);

    if (!user) {
      throw new ResourceNotFoundError();
    }

    user.is_active = false;
    const updatedUser = await this.usersRepository.save(user);

    return { user: updatedUser };
  }
}
