import { Prisma, Role, User } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { IUsersRepository } from "./users-repository";

export class InMemoryUsersRepository implements IUsersRepository {
  public items: User[] = [];

  async findById(id: string): Promise<User | null> {
    return this.items.find((item) => item.id === id) ?? null;
  }

  async findByDocumentHash(documentHash: string): Promise<User | null> {
    return (
      this.items.find((item) => item.document_hash === documentHash) ?? null
    );
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.items.find((item) => item.email === email) ?? null;
  }

  async create(data: Prisma.UserUncheckedCreateInput): Promise<User> {
    const now = new Date();
    const user: User = {
      id: data.id ?? randomUUID(),
      name: data.name,
      email: data.email,
      document: data.document,
      document_hash: data.document_hash,
      password_hash: data.password_hash,
      role: data.role ?? "AGENT",
      is_active: data.is_active ?? true,
      email_verified_at: data.email_verified_at
        ? new Date(data.email_verified_at)
        : null,
      created_at: now,
      updated_at: now,
    };

    this.items.push(user);
    return user;
  }

  async save(user: User): Promise<User> {
    const index = this.items.findIndex((item) => item.id === user.id);
    if (index >= 0) {
      this.items[index] = { ...user, updated_at: new Date() };
      return this.items[index];
    }
    return user;
  }

  async findMany(
    query: string,
    page: number,
    role?: Role,
    isActive?: boolean,
  ): Promise<User[]> {
    return this.filterItems(query, role, isActive).slice(
      (page - 1) * 20,
      page * 20,
    );
  }

  async countMany(
    query: string,
    role?: Role,
    isActive?: boolean,
  ): Promise<number> {
    return this.filterItems(query, role, isActive).length;
  }

  private filterItems(query: string, role?: Role, isActive?: boolean): User[] {
    const normalizedQuery = query.trim().toLowerCase();
    return this.items
      .filter((user) => {
        if (role && user.role !== role) return false;
        if (isActive !== undefined && user.is_active !== isActive) return false;
        if (normalizedQuery) {
          return (
            user.name.toLowerCase().includes(normalizedQuery) ||
            user.email.toLowerCase().includes(normalizedQuery)
          );
        }
        return true;
      })
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
  }
}
