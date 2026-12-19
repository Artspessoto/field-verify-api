import { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from "fastify-type-provider-zod";
import { ZodError, z } from "zod";
import { env } from "~/infra/env";
import { AppError } from "~/shared/errors/app-error";

export const errorHandler = (
  error: FastifyError | Error | unknown,
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const isDevOrTest = env.NODE_ENV === "dev" || env.NODE_ENV === "test";

  if (hasZodFastifySchemaValidationErrors(error)) {
    return reply.status(400).send({
      status: "error",
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
      issues: error.validation,
    });
  }

  if (error instanceof ZodError) {
    return reply.status(400).send({
      status: "error",
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
      issues: z.treeifyError(error),
    });
  }

  if (isResponseSerializationError(error)) {
    request.log.error(
      { err: error, url: request.url, method: request.method },
      "Response serialization mismatch",
    );

    return reply.status(500).send({
      status: "error",
      code: "RESPONSE_SERIALIZATION_ERROR",
      message: isDevOrTest
        ? error.message
        : "An internal error occurred. Please try again later.",
    });
  }

  if (error instanceof AppError) {
    request.log.warn({ code: error.code }, error.message);

    return reply.status(error.statusCode).send({
      status: "error",
      code: error.code,
      message: error.message,
    });
  }

  const prismaError = error as { code?: string };
  if (prismaError?.code === "P2002") {
    request.log.warn({ code: prismaError.code }, "Unique constraint conflict");

    return reply.status(409).send({
      status: "error",
      code: "RESOURCE_CONFLICT",
      message: "A conflicting record already exists.",
    });
  }

  const fastifyError = error as Partial<FastifyError>;
  if (
    typeof fastifyError?.statusCode === "number" &&
    fastifyError.statusCode >= 400 &&
    fastifyError.statusCode < 500
  ) {
    return reply.status(fastifyError.statusCode).send({
      status: "error",
      code: fastifyError.code ?? "HTTP_ERROR",
      message: fastifyError.message ?? "Bad request.",
    });
  }

  request.log.error({ err: error }, "Unhandled server error");

  return reply.status(500).send({
    status: "error",
    code: "INTERNAL_SERVER_ERROR",
    message: isDevOrTest
      ? error instanceof Error
        ? error.message
        : "Internal Server Error"
      : "An internal error occurred. Please try again later.",
  });
};
