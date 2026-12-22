import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  GeneratedUploadUrl,
  GenerateUploadUrlInput,
  IStorageProvider,
} from "./storage-provider";

export interface S3StorageConfig {
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpointUrl?: string;
}

const ALLOWED_IMAGE_CONTENT_TYPE = /^image\/(jpeg|jpg|png|webp|heic)$/i;

export function sanitizeFileName(rawFileName: string): string {
  const baseName = path.basename(rawFileName).trim();
  const sanitized = baseName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.+/, "");
  return sanitized.length > 0 ? sanitized.slice(0, 120) : "evidence.bin";
}

export class S3StorageProvider implements IStorageProvider {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: S3StorageConfig) {
    this.bucket = config.bucket;
    this.client = new S3Client({
      region: config.region,
      endpoint: config.endpointUrl,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: Boolean(config.endpointUrl),
    });
  }

  async generateUploadUrl({
    fileName,
    contentType,
    auditId,
  }: GenerateUploadUrlInput): Promise<GeneratedUploadUrl> {
    const safeFileName = sanitizeFileName(fileName);
    const objectKey = `audits/${auditId}/${randomUUID()}-${safeFileName}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: 600,
    });

    return { objectKey, uploadUrl };
  }

  async generateReadUrl(objectKey: string): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
    });

    return getSignedUrl(this.client, command, {
      expiresIn: 900,
    });
  }

  async exists(objectKey: string): Promise<boolean> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );

      const hasContent =
        typeof head.ContentLength === "number" && head.ContentLength > 0;
      const mimeType =
        typeof head.ContentType === "string"
          ? head.ContentType.split(";")[0].trim()
          : "";
      const isAllowedImage = ALLOWED_IMAGE_CONTENT_TYPE.test(mimeType);

      return hasContent && isAllowedImage;
    } catch (err: unknown) {
      const statusCode =
        typeof err === "object" &&
        err !== null &&
        "$metadata" in err &&
        typeof (err as { $metadata?: { httpStatusCode?: number } }).$metadata
          ?.httpStatusCode === "number"
          ? (err as { $metadata: { httpStatusCode: number } }).$metadata
              .httpStatusCode
          : undefined;

      const errorName =
        typeof err === "object" && err !== null && "name" in err
          ? String((err as { name: unknown }).name)
          : "";

      if (
        statusCode === 404 ||
        errorName === "NotFound" ||
        errorName === "NoSuchKey"
      ) {
        return false;
      }

      throw err;
    }
  }
}
