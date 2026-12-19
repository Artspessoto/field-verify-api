export interface IPiiCipherProvider {
  encrypt(plain: string): string;
  decrypt(cipherText: string): string;
  blindIndex(plain: string): string;
  maskDocument(plain: string): string;
}
