import { describe, expect, it } from "vitest";
import { InvalidEncryptionKeyError } from "~/shared/errors/domain-errors";
import { AesGcmPiiCipherProvider } from "./aes-gcm-pii-cipher-provider";

const VALID_KEY = "0123456789abcdef0123456789abcdef";

describe("AesGcmPiiCipherProvider", () => {
  it("encrypts with a random IV per call and decrypts back accurately", () => {
    const cipher = new AesGcmPiiCipherProvider(VALID_KEY);

    const c1 = cipher.encrypt("52998224725");
    const c2 = cipher.encrypt("52998224725");

    expect(c1).not.toEqual(c2);
    expect(c1.startsWith("v1:")).toBe(true);
    expect(cipher.decrypt(c1)).toBe("52998224725");
    expect(cipher.decrypt(c2)).toBe("52998224725");
  });

  it("detects ciphertext tampering via GCM authentication tag", () => {
    const cipher = new AesGcmPiiCipherProvider(VALID_KEY);
    const encrypted = cipher.encrypt("52998224725");
    const parts = encrypted.split(":");
    parts[3] = Buffer.from("tampered-data").toString("base64");

    expect(() => cipher.decrypt(parts.join(":"))).toThrow();
  });

  it("produces deterministic HMAC blind index independent of CPF formatting", () => {
    const cipher = new AesGcmPiiCipherProvider(
      VALID_KEY,
      "custom-hmac-secret-123456",
    );

    const idx1 = cipher.blindIndex("529.982.247-25");
    const idx2 = cipher.blindIndex("52998224725");

    expect(idx1).toBe(idx2);
    expect(idx1).toHaveLength(64);
  });

  it("masks CPF documents leaving only the last two digits", () => {
    const cipher = new AesGcmPiiCipherProvider(VALID_KEY);

    expect(cipher.maskDocument("52998224725")).toBe("***.***.***-25");
    expect(cipher.maskDocument("529.982.247-25")).toBe("***.***.***-25");
    expect(cipher.maskDocument("")).toBe("***");
  });

  it("rejects encryption keys that are not 32 UTF-8 bytes", () => {
    expect(() => new AesGcmPiiCipherProvider("too-short")).toThrow(
      InvalidEncryptionKeyError,
    );
  });
});
