import type { Request, Response, RequestHandler } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../http/errors.js";

const CSRF_COOKIE = "laundryku_csrf";
const REFRESH_COOKIE = "laundryku_refresh";

export function setRefreshCookie(response: Response, value: string) {
  response.cookie(REFRESH_COOKIE, value, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/v1/auth",
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
}

export function clearRefreshCookie(response: Response) {
  response.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/v1/auth"
  });
}

export function setCsrfCookie(response: Response) {
  const value = randomBytes(32).toString("hex");
  response.cookie(CSRF_COOKIE, value, {
    httpOnly: false,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
  response.setHeader("X-CSRF-Token", value);
  return value;
}

export function requireCsrf(): RequestHandler {
  return (request: Request, _response, next) => {
    if (
      request.method === "POST" &&
      (request.path === "/api/v1/auth/login" ||
        request.path === "/api/v1/auth/register-company")
    ) {
      next();
      return;
    }
    if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") {
      next();
      return;
    }
    if (typeof request.headers.authorization === "string" &&
      request.headers.authorization.startsWith("Bearer ")) {
      next();
      return;
    }
    const cookieValue = request.cookies?.[CSRF_COOKIE];
    const headerValue = request.headers["x-csrf-token"];
    if (
      typeof cookieValue !== "string" ||
      typeof headerValue !== "string" ||
      cookieValue.length !== headerValue.length
    ) {
      next(new AppError("CSRF_VALIDATION_FAILED", "CSRF validation failed.", 403));
      return;
    }
    const matches = timingSafeEqual(Buffer.from(cookieValue), Buffer.from(headerValue));
    if (!matches) {
      next(new AppError("CSRF_VALIDATION_FAILED", "CSRF validation failed.", 403));
      return;
    }
    next();
  };
}

export function readRefreshCookie(request: Request): string | undefined {
  const value = request.cookies?.[REFRESH_COOKIE];
  return typeof value === "string" ? value : undefined;
}
