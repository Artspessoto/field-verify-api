import { User } from "@prisma/client";
import { IHashProvider } from "~/infra/security/hash-provider";
import {
  InvalidCredentialsError,
  UserDeactivatedError,
} from "~/shared/errors/domain-errors";
import { IUsersRepository } from "../repositories/users-repository";

export interface AuthenticateInput {
  email: string;
  password: string;
}

export class AuthenticateUseCase {
  constructor(
    private readonly usersRepository: IUsersRepository,
    private readonly hashProvider: IHashProvider,
  ) {}

  async execute({ email, password }: AuthenticateInput): Promise<{
    user: User;
  }> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.usersRepository.findByEmail(normalizedEmail);

    if (!user) {
      throw new InvalidCredentialsError();
    }

    const passwordMatches = await this.hashProvider.compare(
      password,
      user.password_hash,
    );

    if (!passwordMatches) {
      throw new InvalidCredentialsError();
    }

    if (!user.is_active) {
      throw new UserDeactivatedError();
    }

    return { user };
  }
}
