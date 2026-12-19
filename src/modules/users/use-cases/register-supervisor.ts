import { User } from "@prisma/client";
import { IHashProvider } from "~/infra/security/hash-provider";
import { IPiiCipherProvider } from "~/infra/security/pii-cipher-provider";
import {
  DocumentAlreadyInUseError,
  UserAlreadyExistsError,
} from "~/shared/errors/domain-errors";
import { IUsersRepository } from "../repositories/users-repository";

export interface RegisterSupervisorInput {
  name: string;
  email: string;
  document: string;
  password: string;
}

export class RegisterSupervisorUseCase {
  constructor(
    private readonly usersRepository: IUsersRepository,
    private readonly hashProvider: IHashProvider,
    private readonly piiCipher: IPiiCipherProvider,
  ) {}

  async execute({
    name,
    email,
    document,
    password,
  }: RegisterSupervisorInput): Promise<{ user: User }> {
    const normalizedEmail = email.trim().toLowerCase();
    const existingByEmail =
      await this.usersRepository.findByEmail(normalizedEmail);
    if (existingByEmail) {
      throw new UserAlreadyExistsError();
    }

    const cleanDocument = document.replace(/\D/g, "");
    const documentHash = this.piiCipher.blindIndex(cleanDocument);

    const existingByDocument =
      await this.usersRepository.findByDocumentHash(documentHash);
    if (existingByDocument) {
      throw new DocumentAlreadyInUseError();
    }

    const encryptedDocument = this.piiCipher.encrypt(cleanDocument);
    const passwordHash = await this.hashProvider.hash(password);

    const user = await this.usersRepository.create({
      name: name.trim(),
      email: normalizedEmail,
      document: encryptedDocument,
      document_hash: documentHash,
      password_hash: passwordHash,
      role: "ADMIN",
      email_verified_at: new Date(),
    });

    return { user };
  }
}
