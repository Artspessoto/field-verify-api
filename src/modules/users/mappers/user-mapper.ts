import { User } from "@prisma/client";
import { IPiiCipherProvider } from "~/infra/security/pii-cipher-provider";
import { UserResponse, userResponseSchema } from "../schemas/user.schema";

export class UserMapper {
  constructor(private readonly piiCipher: IPiiCipherProvider) {}

  toHTTP(user: User): UserResponse {
    const plainDocument = this.safeDecrypt(user.document);

    return userResponseSchema.parse({
      id: user.id,
      name: user.name,
      email: user.email,
      document: this.piiCipher.maskDocument(plainDocument),
      role: user.role,
      is_active: user.is_active,
      email_verified_at: user.email_verified_at,
      created_at: user.created_at,
      updated_at: user.updated_at,
    });
  }

  toHTTPList(users: User[]): UserResponse[] {
    return users.map((user) => this.toHTTP(user));
  }

  private safeDecrypt(encryptedDocument: string): string {
    try {
      return this.piiCipher.decrypt(encryptedDocument);
    } catch {
      return "";
    }
  }
}
