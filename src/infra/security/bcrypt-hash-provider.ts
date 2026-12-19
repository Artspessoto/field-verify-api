import { compare, hash } from "bcrypt";
import { IHashProvider } from "./hash-provider";

export class BcryptHashProvider implements IHashProvider {
  constructor(private readonly saltRounds: number = 10) {}

  async hash(plain: string): Promise<string> {
    return hash(plain, this.saltRounds);
  }

  async compare(plain: string, hashed: string): Promise<boolean> {
    return compare(plain, hashed);
  }
}
