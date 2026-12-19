import { User } from "@prisma/client";
import { ResourceNotFoundError } from "~/shared/errors/domain-errors";
import { IUsersRepository } from "../repositories/users-repository";

export class GetUserProfileUseCase {
  constructor(private readonly usersRepository: IUsersRepository) {}

  async execute({ userId }: { userId: string }): Promise<{ user: User }> {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new ResourceNotFoundError();
    }

    return { user };
  }
}
