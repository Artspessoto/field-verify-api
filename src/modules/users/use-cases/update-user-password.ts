import { IHashProvider } from "~/infra/security/hash-provider";
import {
  InvalidCredentialsError,
  ResourceNotFoundError,
  SamePasswordError,
} from "~/shared/errors/domain-errors";
import { IUsersRepository } from "../repositories/users-repository";

export interface UpdateUserPasswordInput {
  userId: string;
  oldPassword: string;
  newPassword: string;
}

export class UpdateUserPasswordUseCase {
  constructor(
    private readonly usersRepository: IUsersRepository,
    private readonly hashProvider: IHashProvider,
  ) {}

  async execute({
    userId,
    oldPassword,
    newPassword,
  }: UpdateUserPasswordInput): Promise<void> {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new ResourceNotFoundError();
    }

    const oldMatches = await this.hashProvider.compare(
      oldPassword,
      user.password_hash,
    );
    if (!oldMatches) {
      throw new InvalidCredentialsError();
    }

    if (oldPassword === newPassword) {
      throw new SamePasswordError();
    }

    user.password_hash = await this.hashProvider.hash(newPassword);
    await this.usersRepository.save(user);
  }
}
