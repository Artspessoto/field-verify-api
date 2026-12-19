import { Prisma, Role, User } from "@prisma/client";
import { prisma } from "~/infra/database/prisma";
import { IUsersRepository } from "./users-repository";

export class PrismaUsersRepository implements IUsersRepository {
  async findById(id: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  }

  async findByDocumentHash(documentHash: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { document_hash: documentHash } });
  }

  async findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { email } });
  }

  async create(data: Prisma.UserUncheckedCreateInput): Promise<User> {
    return prisma.user.create({ data });
  }

  async save(user: User): Promise<User> {
    return prisma.user.update({
      where: { id: user.id },
      data: {
        name: user.name,
        email: user.email,
        document: user.document,
        document_hash: user.document_hash,
        password_hash: user.password_hash,
        role: user.role,
        is_active: user.is_active,
        email_verified_at: user.email_verified_at,
      },
    });
  }

  async findMany(
    query: string,
    page: number,
    role?: Role,
    isActive?: boolean,
  ): Promise<User[]> {
    return prisma.user.findMany({
      where: {
        role,
        is_active: isActive,
        OR: query
          ? [
              { name: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
            ]
          : undefined,
      },
      orderBy: { created_at: "desc" },
      take: 20,
      skip: (page - 1) * 20,
    });
  }

  async countMany(
    query: string,
    role?: Role,
    isActive?: boolean,
  ): Promise<number> {
    return prisma.user.count({
      where: {
        role,
        is_active: isActive,
        OR: query
          ? [
              { name: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
            ]
          : undefined,
      },
    });
  }
}
