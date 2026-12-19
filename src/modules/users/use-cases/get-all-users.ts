import { Role, User } from "@prisma/client";
import { IUsersRepository } from "../repositories/users-repository";

export interface GetAllUsersInput {
  query: string;
  page: number;
  role?: Role;
  isActive?: boolean;
}

export class GetAllUsersUseCase {
  constructor(private readonly usersRepository: IUsersRepository) {}

  async execute({
    query,
    page,
    role,
    isActive,
  }: GetAllUsersInput): Promise<{ users: User[]; totalCount: number }> {
    const [users, totalCount] = await Promise.all([
      this.usersRepository.findMany(query, page, role, isActive),
      this.usersRepository.countMany(query, role, isActive),
    ]);

    return { users, totalCount };
  }
}
