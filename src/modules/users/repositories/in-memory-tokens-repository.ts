import { Prisma, Token, TokenType } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { InMemoryUsersRepository } from "./in-memory-users-repository";
import { ITokensRepository } from "./tokens-repository";

export class InMemoryTokensRepository implements ITokensRepository {
  public items: Token[] = [];

  constructor(private readonly usersRepository?: InMemoryUsersRepository) {}

  async create(data: Prisma.TokenUncheckedCreateInput): Promise<Token> {
    const token: Token = {
      id: data.id ?? randomUUID(),
      token: data.token ?? randomUUID(),
      type: data.type,
      user_id: data.user_id,
      expires_at: new Date(data.expires_at),
      created_at: new Date(),
    };

    this.items.push(token);
    return token;
  }

  async findByToken(token: string): Promise<Token | null> {
    return this.items.find((item) => item.token === token) ?? null;
  }

  async delete(id: string): Promise<void> {
    this.items = this.items.filter((item) => item.id !== id);
  }

  async deleteManyByUserAndType(
    userId: string,
    type: TokenType,
  ): Promise<void> {
    this.items = this.items.filter(
      (item) => !(item.user_id === userId && item.type === type),
    );
  }

  async completeEmailVerification(
    userId: string,
    verifiedAt: Date,
  ): Promise<void> {
    if (this.usersRepository) {
      const user = await this.usersRepository.findById(userId);
      if (user) {
        user.email_verified_at = verifiedAt;
        await this.usersRepository.save(user);
      }
    }
    await this.deleteManyByUserAndType(userId, "EMAIL_VERIFICATION");
  }

  async completePasswordReset(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    if (this.usersRepository) {
      const user = await this.usersRepository.findById(userId);
      if (user) {
        user.password_hash = passwordHash;
        await this.usersRepository.save(user);
      }
    }
    await this.deleteManyByUserAndType(userId, "PASSWORD_RESET");
  }
}
