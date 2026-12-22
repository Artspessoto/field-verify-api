import { checkDatabaseHealth } from "~/infra/database/prisma";
import { env } from "~/infra/env";
import { AuthUserLoader } from "~/infra/http/middlewares/verify-jwt";
import { IMailProvider } from "~/infra/mail/mail-provider";
import { InMemoryMailProvider } from "~/infra/mail/in-memory-mail-provider";
import { NodemailerMailProvider } from "~/infra/mail/nodemailer-mail-provider";
import { AesGcmPiiCipherProvider } from "~/infra/security/aes-gcm-pii-cipher-provider";
import { BcryptHashProvider } from "~/infra/security/bcrypt-hash-provider";
import { FakeHashProvider } from "~/infra/security/fake-hash-provider";
import { FakePiiCipherProvider } from "~/infra/security/fake-pii-cipher-provider";
import { IHashProvider } from "~/infra/security/hash-provider";
import { IPiiCipherProvider } from "~/infra/security/pii-cipher-provider";
import { InMemoryStorageProvider } from "~/infra/storage/in-memory-storage-provider";
import { S3StorageProvider } from "~/infra/storage/s3-storage-provider";
import { IStorageProvider } from "~/infra/storage/storage-provider";
import {
  AuditsModule,
  createAuditsModule,
} from "~/modules/audits/audits.container";
import { IAuditsRepository } from "~/modules/audits/repositories/audits-repository";
import { InMemoryAuditsRepository } from "~/modules/audits/repositories/in-memory-audits-repository";
import { PrismaAuditsRepository } from "~/modules/audits/repositories/prisma-audits-repository";
import {
  createMerchantsModule,
  MerchantsModule,
} from "~/modules/merchants/merchants.container";
import { InMemoryMerchantsRepository } from "~/modules/merchants/repositories/in-memory-merchants-repository";
import { IMerchantsRepository } from "~/modules/merchants/repositories/merchants-repository";
import { PrismaMerchantsRepository } from "~/modules/merchants/repositories/prisma-merchants-repository";
import { InMemoryTokensRepository } from "~/modules/users/repositories/in-memory-tokens-repository";
import { InMemoryUsersRepository } from "~/modules/users/repositories/in-memory-users-repository";
import { PrismaTokensRepository } from "~/modules/users/repositories/prisma-tokens-repository";
import { PrismaUsersRepository } from "~/modules/users/repositories/prisma-users-repository";
import { ITokensRepository } from "~/modules/users/repositories/tokens-repository";
import { IUsersRepository } from "~/modules/users/repositories/users-repository";
import {
  createUsersModule,
  UsersModule,
} from "~/modules/users/users.container";

export interface AppContainer {
  users: UsersModule;
  merchants: MerchantsModule;
  audits: AuditsModule;
  checkDatabase: () => Promise<boolean>;
  findAuthUser: AuthUserLoader;
}

export interface RawContainerDependencies {
  usersRepository: IUsersRepository;
  tokensRepository: ITokensRepository;
  merchantsRepository: IMerchantsRepository;
  auditsRepository: IAuditsRepository;
  hashProvider: IHashProvider;
  piiCipher: IPiiCipherProvider;
  storageProvider: IStorageProvider;
  mailProvider: IMailProvider;
  appWebUrl: string;
  checkDatabase: () => Promise<boolean>;
}

export function buildContainerFromDeps(
  deps: RawContainerDependencies,
): AppContainer {
  return {
    users: createUsersModule({
      usersRepository: deps.usersRepository,
      tokensRepository: deps.tokensRepository,
      hashProvider: deps.hashProvider,
      piiCipher: deps.piiCipher,
      mailProvider: deps.mailProvider,
      appWebUrl: deps.appWebUrl,
    }),
    merchants: createMerchantsModule({
      merchantsRepository: deps.merchantsRepository,
    }),
    audits: createAuditsModule({
      auditsRepository: deps.auditsRepository,
      merchantsRepository: deps.merchantsRepository,
      usersRepository: deps.usersRepository,
      storageProvider: deps.storageProvider,
    }),
    checkDatabase: deps.checkDatabase,
    findAuthUser: async (userId: string) => {
      const user = await deps.usersRepository.findById(userId);
      if (!user) {
        return null;
      }
      return {
        id: user.id,
        role: user.role,
        is_active: user.is_active,
      };
    },
  };
}

export function createProductionContainer(): AppContainer {
  const saltRounds = env.NODE_ENV === "test" ? 4 : 10;

  return buildContainerFromDeps({
    usersRepository: new PrismaUsersRepository(),
    tokensRepository: new PrismaTokensRepository(),
    merchantsRepository: new PrismaMerchantsRepository(),
    auditsRepository: new PrismaAuditsRepository(),
    hashProvider: new BcryptHashProvider(saltRounds),
    piiCipher: new AesGcmPiiCipherProvider(env.ENCRYPTION_KEY, env.HMAC_SECRET),
    storageProvider: new S3StorageProvider({
      region: env.AWS_REGION,
      bucket: env.AWS_S3_BUCKET,
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      endpointUrl: env.AWS_ENDPOINT_URL,
    }),
    mailProvider: new NodemailerMailProvider({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      from: env.SMTP_FROM,
      nodeEnv: env.NODE_ENV,
    }),
    appWebUrl: env.APP_WEB_URL,
    checkDatabase: checkDatabaseHealth,
  });
}

export interface TestContainerContext {
  container: AppContainer;
  usersRepository: InMemoryUsersRepository;
  tokensRepository: InMemoryTokensRepository;
  merchantsRepository: InMemoryMerchantsRepository;
  auditsRepository: InMemoryAuditsRepository;
  hashProvider: FakeHashProvider;
  piiCipher: FakePiiCipherProvider;
  storageProvider: InMemoryStorageProvider;
  mailProvider: InMemoryMailProvider;
}

export function createTestContainer(): TestContainerContext {
  const usersRepository = new InMemoryUsersRepository();
  const tokensRepository = new InMemoryTokensRepository(usersRepository);
  const merchantsRepository = new InMemoryMerchantsRepository();
  const auditsRepository = new InMemoryAuditsRepository(merchantsRepository);
  const hashProvider = new FakeHashProvider();
  const piiCipher = new FakePiiCipherProvider();
  const storageProvider = new InMemoryStorageProvider();
  const mailProvider = new InMemoryMailProvider();

  const container = buildContainerFromDeps({
    usersRepository,
    tokensRepository,
    merchantsRepository,
    auditsRepository,
    hashProvider,
    piiCipher,
    storageProvider,
    mailProvider,
    appWebUrl: "http://localhost:3000",
    checkDatabase: async () => true,
  });

  return {
    container,
    usersRepository,
    tokensRepository,
    merchantsRepository,
    auditsRepository,
    hashProvider,
    piiCipher,
    storageProvider,
    mailProvider,
  };
}
