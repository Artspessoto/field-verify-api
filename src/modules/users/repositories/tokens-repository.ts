import { Prisma, Token, TokenType } from "@prisma/client";

export interface ITokensRepository {
  create(data: Prisma.TokenUncheckedCreateInput): Promise<Token>;
  findByToken(token: string): Promise<Token | null>;
  delete(id: string): Promise<void>;
  deleteManyByUserAndType(userId: string, type: TokenType): Promise<void>;
  completeEmailVerification(userId: string, verifiedAt: Date): Promise<void>;
  completePasswordReset(userId: string, passwordHash: string): Promise<void>;
}
