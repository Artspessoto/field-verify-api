import { User } from "@prisma/client";
import { ResourceNotFoundError } from "~/shared/errors/domain-errors";
import { IUsersRepository } from "../repositories/users-repository";

export class ActivateUserUseCase {
  constructor(private readonly usersRepository: IUsersRepository) {}

  async execute({ userId }: { userId: string }): Promise<{ user: User }> {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new ResourceNotFoundError();
    }

    user.is_active = true;
    const updatedUser = await this.usersRepository.save(user);

    return { user: updatedUser };
  }
}
