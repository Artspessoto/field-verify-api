import crypto from "node:crypto";
import { InvalidEncryptionKeyError } from "~/shared/errors/domain-errors";
import { IPiiCipherProvider } from "./pii-cipher-provider";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const VERSION_PREFIX = "v1";

export class AesGcmPiiCipherProvider implements IPiiCipherProvider {
  private readonly encryptionKey: Buffer;
  private readonly hmacKey: Buffer;

  constructor(encryptionKey: string, hmacSecret?: string) {
    const keyBuffer = Buffer.from(encryptionKey, "utf8");
    if (keyBuffer.length !== 32) {
      throw new InvalidEncryptionKeyError();
    }

    this.encryptionKey = keyBuffer;
    this.hmacKey = hmacSecret
      ? Buffer.from(hmacSecret, "utf8")
      : Buffer.from(
          crypto.hkdfSync(
            "sha256",
            keyBuffer,
            "fieldverify-pii-salt",
            "blind-index-v1",
            32,
          ),
        );
  }

  encrypt(plain: string): string {
    const iv = crypto.randomBytes(IV_LENGTH_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, this.encryptionKey, iv);

    const encrypted = Buffer.concat([
      cipher.update(plain, "utf8"),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    return [
      VERSION_PREFIX,
      iv.toString("base64"),
      authTag.toString("base64"),
      encrypted.toString("base64"),
    ].join(":");
  }

  decrypt(cipherText: string): string {
    const [version, ivB64, authTagB64, encryptedB64] = cipherText.split(":");

    if (version !== VERSION_PREFIX || !ivB64 || !authTagB64 || !encryptedB64) {
      throw new Error("Unsupported or malformed ciphertext format.");
    }

    const iv = Buffer.from(ivB64, "base64");
    const authTag = Buffer.from(authTagB64, "base64");
    const encrypted = Buffer.from(encryptedB64, "base64");

    const decipher = crypto.createDecipheriv(ALGORITHM, this.encryptionKey, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    return decrypted.toString("utf8");
  }

  blindIndex(plain: string): string {
    const normalized = plain.replace(/\D/g, "");
    return crypto
      .createHmac("sha256", this.hmacKey)
      .update(normalized)
      .digest("hex");
  }

  maskDocument(plain: string): string {
    const digits = plain.replace(/\D/g, "");
    if (digits.length < 2) {
      return "***";
    }
    const suffix = digits.slice(-2);
    return `***.***.***-${suffix}`;
  }
}
