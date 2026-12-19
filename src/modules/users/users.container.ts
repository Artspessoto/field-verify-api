import { IMailProvider } from "~/infra/mail/mail-provider";
import { IHashProvider } from "~/infra/security/hash-provider";
import { IPiiCipherProvider } from "~/infra/security/pii-cipher-provider";
import { UserMapper } from "./mappers/user-mapper";
import { ITokensRepository } from "./repositories/tokens-repository";
import { IUsersRepository } from "./repositories/users-repository";
import { ActivateUserUseCase } from "./use-cases/activate-user";
import { AuthenticateUseCase } from "./use-cases/authenticate";
import { DeactivateUserUseCase } from "./use-cases/deactivate-user";
import { GetAllUsersUseCase } from "./use-cases/get-all-users";
import { GetUserProfileUseCase } from "./use-cases/get-user-profile";
import { RefreshSessionUseCase } from "./use-cases/refresh-session";
import { RegisterSupervisorUseCase } from "./use-cases/register-supervisor";
import { RegisterUserUseCase } from "./use-cases/register-user";
import { ResendVerificationEmailUseCase } from "./use-cases/resend-verification-email";
import { ResetPasswordUseCase } from "./use-cases/reset-password";
import { SendPasswordResetUseCase } from "./use-cases/send-password-reset";
import { UpdateUserPasswordUseCase } from "./use-cases/update-user-password";
import { UpdateUserProfileUseCase } from "./use-cases/update-user-profile";
import { VerifyEmailUseCase } from "./use-cases/verify-email";

export interface UsersModuleDeps {
  usersRepository: IUsersRepository;
  tokensRepository: ITokensRepository;
  hashProvider: IHashProvider;
  piiCipher: IPiiCipherProvider;
  mailProvider: IMailProvider;
  appWebUrl: string;
}

export function createUsersModule(deps: UsersModuleDeps) {
  return {
    mapper: new UserMapper(deps.piiCipher),
    registerUser: new RegisterUserUseCase(
      deps.usersRepository,
      deps.tokensRepository,
      deps.hashProvider,
      deps.piiCipher,
      deps.mailProvider,
      deps.appWebUrl,
    ),
    registerSupervisor: new RegisterSupervisorUseCase(
      deps.usersRepository,
      deps.hashProvider,
      deps.piiCipher,
    ),
    authenticate: new AuthenticateUseCase(
      deps.usersRepository,
      deps.hashProvider,
    ),
    refreshSession: new RefreshSessionUseCase(deps.usersRepository),
    getUserProfile: new GetUserProfileUseCase(deps.usersRepository),
    updateUserProfile: new UpdateUserProfileUseCase(
      deps.usersRepository,
      deps.tokensRepository,
      deps.piiCipher,
      deps.mailProvider,
      deps.appWebUrl,
    ),
    updateUserPassword: new UpdateUserPasswordUseCase(
      deps.usersRepository,
      deps.hashProvider,
    ),
    getAllUsers: new GetAllUsersUseCase(deps.usersRepository),
    deactivateUser: new DeactivateUserUseCase(deps.usersRepository),
    activateUser: new ActivateUserUseCase(deps.usersRepository),
    verifyEmail: new VerifyEmailUseCase(
      deps.usersRepository,
      deps.tokensRepository,
    ),
    resendVerificationEmail: new ResendVerificationEmailUseCase(
      deps.usersRepository,
      deps.tokensRepository,
      deps.mailProvider,
      deps.appWebUrl,
    ),
    sendPasswordReset: new SendPasswordResetUseCase(
      deps.usersRepository,
      deps.tokensRepository,
      deps.mailProvider,
      deps.appWebUrl,
    ),
    resetPassword: new ResetPasswordUseCase(
      deps.usersRepository,
      deps.tokensRepository,
      deps.hashProvider,
    ),
  };
}

export type UsersModule = ReturnType<typeof createUsersModule>;
