import type { Request, RequestHandler } from "express";
import { AppError } from "../http/errors.js";

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  code: string;
  key?: (request: Request) => string;
}) {
  const buckets = new Map<string, Bucket>();
  return ((request, _response, next) => {
    const now = Date.now();
    const key = options.key ? options.key(request) : (request.ip ?? "unknown");
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }
    current.count += 1;
    if (current.count > options.max) {
      next(new AppError(options.code, "Too many requests. Try again later.", 429));
      return;
    }
    next();
  }) satisfies RequestHandler;
}
