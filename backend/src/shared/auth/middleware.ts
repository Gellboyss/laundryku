import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { prisma } from "../prisma/client.js";
import { AppError } from "../http/errors.js";

interface AccessPayload {
  sub: string;
  membershipId: string;
}

export const requireAuth: RequestHandler = async (request, _response, next) => {
  try {
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
    }

    const payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE
    }) as AccessPayload;
    if (!payload.sub || !payload.membershipId) {
      throw new AppError("UNAUTHENTICATED", "Invalid authentication token.", 401);
    }

    const membership = await prisma.tenantMembership.findFirst({
      where: {
        id: payload.membershipId,
        userId: payload.sub,
        status: "ACTIVE",
        tenant: { status: { notIn: ["SUSPENDED", "CANCELLED"] } },
        user: { status: "ACTIVE", deletedAt: null }
      },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true }
                }
              }
            }
          }
        },
        outlets: true
      }
    });

    if (!membership) {
      throw new AppError("UNAUTHENTICATED", "The membership is no longer active.", 401);
    }

    request.authContext = {
      userId: payload.sub,
      tenantId: membership.tenantId,
      membershipId: membership.id,
      outletIds: membership.outlets.map((assignment) => assignment.outletId),
      permissions: [
        ...new Set(
          membership.roles.flatMap((membershipRole) =>
            membershipRole.role.permissions.map((rolePermission) =>
              rolePermission.permission.code
            )
          )
        )
      ]
    };
    next();
  } catch (error) {
    if (
      error instanceof jwt.JsonWebTokenError ||
      error instanceof jwt.TokenExpiredError ||
      error instanceof jwt.NotBeforeError
    ) {
      next(new AppError("UNAUTHENTICATED", "Access token is invalid or expired.", 401));
      return;
    }
    next(error);
  }
};

export function requirePermission(permission: string): RequestHandler {
  return (request, _response, next) => {
    if (!request.authContext) {
      next(new AppError("UNAUTHENTICATED", "Authentication is required.", 401));
      return;
    }
    if (!request.authContext.permissions.includes(permission)) {
      next(new AppError("FORBIDDEN", "You do not have permission for this operation.", 403));
      return;
    }
    next();
  };
}
