import { IPiiCipherProvider } from "./pii-cipher-provider";

export class FakePiiCipherProvider implements IPiiCipherProvider {
  encrypt(plain: string): string {
    return `enc:${plain}`;
  }

  decrypt(cipherText: string): string {
    return cipherText.startsWith("enc:") ? cipherText.slice(4) : cipherText;
  }

  blindIndex(plain: string): string {
    return `idx:${plain.replace(/\D/g, "")}`;
  }

  maskDocument(plain: string): string {
    const digits = plain.replace(/\D/g, "");
    if (digits.length < 2) {
      return "***";
    }
    return `***.***.***-${digits.slice(-2)}`;
  }
}
