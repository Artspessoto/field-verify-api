import { AppError } from "./app-error";

export class ResourceNotFoundError extends AppError {
  public readonly statusCode = 404;
  public readonly code = "RESOURCE_NOT_FOUND";

  constructor(message = "Resource not found.") {
    super(message);
  }
}

export class InvalidCredentialsError extends AppError {
  public readonly statusCode = 401;
  public readonly code = "INVALID_CREDENTIALS";

  constructor() {
    super("Invalid credentials.");
  }
}

export class InvalidRefreshTokenError extends AppError {
  public readonly statusCode = 401;
  public readonly code = "INVALID_REFRESH_TOKEN";

  constructor() {
    super("Refresh token is missing, invalid, or expired.");
  }
}

export class UserAlreadyExistsError extends AppError {
  public readonly statusCode = 409;
  public readonly code = "USER_ALREADY_EXISTS";

  constructor() {
    super("E-mail already exists.");
  }
}

export class DocumentAlreadyInUseError extends AppError {
  public readonly statusCode = 409;
  public readonly code = "USER_DOCUMENT_IN_USE";

  constructor() {
    super("User document is already in use.");
  }
}

export class UserDeactivatedError extends AppError {
  public readonly statusCode = 403;
  public readonly code = "USER_DEACTIVATED";

  constructor() {
    super(
      "This account has been deactivated. Please contact an administrator.",
    );
  }
}

export class UserEmailNotVerifiedError extends AppError {
  public readonly statusCode = 403;
  public readonly code = "USER_EMAIL_NOT_VERIFIED";

  constructor() {
    super(
      "User email must be verified to perform this action. Please check your inbox.",
    );
  }
}

export class EmailAlreadyVerifiedError extends AppError {
  public readonly statusCode = 409;
  public readonly code = "EMAIL_ALREADY_VERIFIED";

  constructor() {
    super("User email is already verified.");
  }
}

export class CannotDeactivateSelfError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "CANNOT_DEACTIVATE_SELF";

  constructor() {
    super("Administrators cannot deactivate their own account.");
  }
}

export class SamePasswordError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "SAME_PASSWORD";

  constructor() {
    super("New password must be different from the current password.");
  }
}

export class InvalidTokenError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "INVALID_TOKEN";

  constructor() {
    super("Invalid token provided.");
  }
}

export class TokenExpiredError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "TOKEN_EXPIRED";

  constructor() {
    super("This token has expired. Please request a new one.");
  }
}

export class MerchantAlreadyExistsError extends AppError {
  public readonly statusCode = 409;
  public readonly code = "MERCHANT_ALREADY_EXISTS";

  constructor() {
    super("Merchant with this tax identification number already exists.");
  }
}

export class IncompleteAddressUpdateError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "INCOMPLETE_ADDRESS_UPDATE";

  constructor(
    message = "To update address or location, you must provide both latitude and longitude.",
  ) {
    super(message);
  }
}

export class CannotAuditInactiveMerchantError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "CANNOT_AUDIT_INACTIVE_MERCHANT";

  constructor() {
    super("Cannot audit an inactive merchant.");
  }
}

export class MaxDistanceError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "MAX_DISTANCE_EXCEEDED";

  constructor() {
    super("Agent distance is greater than 100 meters from the merchant.");
  }
}

export class MaxDailyAuditsError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "MAX_DAILY_AUDITS_REACHED";

  constructor() {
    super("Agent has already performed an audit for this merchant today.");
  }
}

export class AgentHasPendingAuditError extends AppError {
  public readonly statusCode = 409;
  public readonly code = "AGENT_HAS_PENDING_AUDIT";

  constructor() {
    super(
      "Agent already has an audit in progress. Please complete it before starting a new one.",
    );
  }
}

export class UnauthorizedAuditAccessError extends AppError {
  public readonly statusCode = 403;
  public readonly code = "UNAUTHORIZED_AUDIT_ACCESS";

  constructor() {
    super(
      "You do not have permission to access or modify this audit. It belongs to another agent.",
    );
  }
}

export class AuditAlreadySubmittedError extends AppError {
  public readonly statusCode = 409;
  public readonly code = "AUDIT_ALREADY_SUBMITTED";

  constructor() {
    super(
      "This audit has already been submitted and its state cannot be modified.",
    );
  }
}

export class MinimumPhotosRequiredError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "MINIMUM_PHOTOS_REQUIRED";

  constructor() {
    super(
      "You must provide at least 3 unique photographic evidences to complete the audit.",
    );
  }
}

export class InvalidEvidenceKeyError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "INVALID_EVIDENCE_KEY";

  constructor() {
    super(
      "One or more photographic evidence keys are invalid or do not belong to this audit.",
    );
  }
}

export class EvidenceNotUploadedError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "EVIDENCE_NOT_UPLOADED";

  constructor() {
    super(
      "One or more photographic evidences were not found in object storage.",
    );
  }
}

export class MinimumStayTimeNotMetError extends AppError {
  public readonly statusCode = 403;
  public readonly code = "MINIMUM_STAY_TIME_NOT_MET";

  constructor() {
    super(
      "You must stay at the location for at least 20 minutes before submitting the audit.",
    );
  }
}

export class InvalidAuditStateError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "INVALID_AUDIT_STATE";

  constructor(message = "Invalid audit state for this operation.") {
    super(message);
  }
}

export class AuditNotEvaluatedError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "AUDIT_NOT_EVALUATED";

  constructor() {
    super("Cannot override an audit that has not been evaluated yet.");
  }
}

export class SelfEvaluationNotAllowedError extends AppError {
  public readonly statusCode = 403;
  public readonly code = "SELF_EVALUATION_NOT_ALLOWED";

  constructor() {
    super(
      "Segregation of duties violation: a supervisor cannot evaluate or override their own audit.",
    );
  }
}

export class SupervisorReviewRequiredError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "SUPERVISOR_REVIEW_REQUIRED";

  constructor() {
    super(
      "A written justification is required when rejecting an audit or flagging it as fraud suspect.",
    );
  }
}

export class SameAuditStatusError extends AppError {
  public readonly statusCode = 400;
  public readonly code = "SAME_AUDIT_STATUS";

  constructor() {
    super("The new override status must be different from the current status.");
  }
}

export class StaleMerchantLocationError extends AppError {
  public readonly statusCode = 409;
  public readonly code = "STALE_MERCHANT_LOCATION";

  constructor() {
    super(
      "Cannot approve this audit because the merchant's registered coordinates changed after check-in.",
    );
  }
}

export class InvalidEncryptionKeyError extends AppError {
  public readonly statusCode = 500;
  public readonly code = "INVALID_ENCRYPTION_KEY";

  constructor() {
    super("The encryption key must be exactly 32 UTF-8 bytes long.");
  }
}
