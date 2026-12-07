import type { Request } from "express";
import type { AuthContext } from "./types.js";

declare global {
  namespace Express {
    interface Request {
      authContext?: AuthContext;
    }
  }
}

export function getAuthContext(request: Request): AuthContext {
  if (!request.authContext) {
    throw new Error("Authentication context is missing.");
  }
  return request.authContext;
}
