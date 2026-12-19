import { IHashProvider } from "./hash-provider";

export class FakeHashProvider implements IHashProvider {
  async hash(plain: string): Promise<string> {
    return `hashed:${plain}`;
  }

  async compare(plain: string, hashed: string): Promise<boolean> {
    return hashed === `hashed:${plain}`;
  }
}
