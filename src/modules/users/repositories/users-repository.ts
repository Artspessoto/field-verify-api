import { Prisma, Role, User } from "@prisma/client";

export interface IUsersRepository {
  create(data: Prisma.UserUncheckedCreateInput): Promise<User>;
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  findByDocumentHash(documentHash: string): Promise<User | null>;
  save(user: User): Promise<User>;
  findMany(
    query: string,
    page: number,
    role?: Role,
    isActive?: boolean,
  ): Promise<User[]>;
  countMany(query: string, role?: Role, isActive?: boolean): Promise<number>;
}
