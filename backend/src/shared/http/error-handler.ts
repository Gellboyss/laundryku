import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "./errors.js";
import { logger } from "../../config/logger.js";

export const errorHandler: ErrorRequestHandler = (error, _request, response) => {
  if (error instanceof ZodError) {
    response.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "The request contains invalid data.",
        details: error.flatten()
      }
    });
    return;
  }

  if (error instanceof AppError) {
    response.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details
      }
    });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
    response.status(409).json({
      success: false,
      error: {
        code: "CONCURRENT_UPDATE_CONFLICT",
        message: "The resource changed concurrently. Retry the operation.",
        details: []
      }
    });
    return;
  }

  logger.error({ err: error }, "Unhandled application error");
  response.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred."
    }
  });
};
