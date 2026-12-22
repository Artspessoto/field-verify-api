import { Prisma, Token, TokenType } from "@prisma/client";
import { prisma } from "~/infra/database/prisma";
import { ITokensRepository } from "./tokens-repository";

export class PrismaTokensRepository implements ITokensRepository {
  async create(data: Prisma.TokenUncheckedCreateInput): Promise<Token> {
    return prisma.token.create({ data });
  }

  async findByToken(token: string): Promise<Token | null> {
    return prisma.token.findUnique({ where: { token } });
  }

  async delete(id: string): Promise<void> {
    //change to deleteMany to prevents double-click with expired token
    await prisma.token.deleteMany({ where: { id } });
  }

  async deleteManyByUserAndType(
    userId: string,
    type: TokenType,
  ): Promise<void> {
    await prisma.token.deleteMany({
      where: { user_id: userId, type },
    });
  }

  async completeEmailVerification(
    userId: string,
    verifiedAt: Date,
  ): Promise<void> {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { email_verified_at: verifiedAt },
      }),
      prisma.token.deleteMany({
        where: { user_id: userId, type: "EMAIL_VERIFICATION" },
      }),
    ]);
  }

  async completePasswordReset(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { password_hash: passwordHash },
      }),
      prisma.token.deleteMany({
        where: { user_id: userId, type: "PASSWORD_RESET" },
      }),
    ]);
  }
}
