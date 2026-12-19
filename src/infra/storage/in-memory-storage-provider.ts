import { randomUUID } from "node:crypto";
import { sanitizeFileName } from "./s3-storage-provider";
import {
  GeneratedUploadUrl,
  GenerateUploadUrlInput,
  IStorageProvider,
} from "./storage-provider";

export class InMemoryStorageProvider implements IStorageProvider {
  public readonly uploadedObjects = new Set<string>();

  async generateUploadUrl({
    fileName,
    auditId,
  }: GenerateUploadUrlInput): Promise<GeneratedUploadUrl> {
    const safeFileName = sanitizeFileName(fileName);
    const objectKey = `audits/${auditId}/${randomUUID()}-${safeFileName}`;

    return {
      objectKey,
      uploadUrl: `https://storage.local.test/upload/${encodeURIComponent(objectKey)}?sig=put`,
    };
  }

  async generateReadUrl(objectKey: string): Promise<string> {
    return `https://storage.local.test/read/${encodeURIComponent(objectKey)}?sig=get`;
  }

  async exists(objectKey: string): Promise<boolean> {
    return this.uploadedObjects.has(objectKey);
  }

  markUploaded(objectKey: string): void {
    this.uploadedObjects.add(objectKey);
  }
}
