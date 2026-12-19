export interface GenerateUploadUrlInput {
  fileName: string;
  contentType: string;
  auditId: string;
}

export interface GeneratedUploadUrl {
  objectKey: string;
  uploadUrl: string;
}

/**
 * ISP: Segregated storage ports so each use case depends only on the capability it requires.
 */
export interface IUploadUrlSigner {
  generateUploadUrl(input: GenerateUploadUrlInput): Promise<GeneratedUploadUrl>;
}

export interface IReadUrlSigner {
  generateReadUrl(objectKey: string): Promise<string>;
}

export interface IObjectVerifier {
  exists(objectKey: string): Promise<boolean>;
}

export interface IStorageProvider
  extends IUploadUrlSigner, IReadUrlSigner, IObjectVerifier {}
