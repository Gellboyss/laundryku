import { Router } from "express";
import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../shared/prisma/client.js";
import { AppError } from "../../shared/http/errors.js";
import { success } from "../../shared/http/responses.js";
import { requireAuth } from "../../shared/auth/middleware.js";
import {
  clearRefreshCookie,
  readRefreshCookie,
  setCsrfCookie,
  setRefreshCookie
} from "../../shared/auth/cookies.js";
import { createRateLimiter } from "../../shared/security/rate-limit.js";

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  code: "LOGIN_RATE_LIMITED",
  key: (request) => `${request.ip}:${String(request.body?.email ?? "").toLowerCase()}`
});

const refreshLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  code: "REFRESH_RATE_LIMITED"
});

const recoveryLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 3,
  code: "PASSWORD_RECOVERY_RATE_LIMITED",
  key: (request) => `${request.ip}:${String(request.body?.email ?? "").toLowerCase()}`
});

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function loginAttemptKey(request: { ip?: string }, email: string) {
  return `${email}:${request.ip ?? "unknown"}`;
}

export const authRouter = Router();

const registerSchema = z.object({
  companyName: z.string().trim().min(2).max(191),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  fullName: z.string().trim().min(2).max(191),
  email: z.string().trim().email().max(191).transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(128)
});

authRouter.post("/register-company", async (request, response, next) => {
  try {
    const input = registerSchema.parse(request.body);
    const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
    if (existingUser) {
      throw new AppError("EMAIL_IN_USE", "This email is already registered.", 409);
    }

    const passwordHash = await argon2.hash(input.password);
    const ownerPermissions = [
      "tenant:manage",
      "user:manage",
      "outlet:manage",
      "customer:manage",
      "service:manage",
      "order:manage",
      "operation:manage",
      "payment:manage",
      "report:view",
      "inventory:manage",
      "purchasing:manage",
      "finance:manage",
      "crm:manage",
      "subscription:manage"
    ];

    const result = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: input.companyName,
          slug: input.slug,
          status: "TRIAL"
        }
      });
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          fullName: input.fullName
        }
      });
      const membership = await tx.tenantMembership.create({
        data: { tenantId: tenant.id, userId: user.id, status: "ACTIVE" }
      });
      const role = await tx.role.create({
        data: {
          tenantId: tenant.id,
          code: "TENANT_OWNER",
          name: "Tenant Owner",
          scope: "TENANT"
        }
      });
      for (const code of ownerPermissions) {
        const permission = await tx.permission.upsert({
          where: { code },
          update: {},
          create: { code, name: code }
        });
        await tx.rolePermission.create({
          data: { roleId: role.id, permissionId: permission.id }
        });
      }
      await tx.membershipRole.create({
        data: { membershipId: membership.id, roleId: role.id }
      });
      return { tenant, user, membership };
    });

    response.status(201).json(
      success({
        tenant: { id: result.tenant.id, name: result.tenant.name, slug: result.tenant.slug },
        user: { id: result.user.id, email: result.user.email, fullName: result.user.fullName }
      })
    );
  } catch (error) {
    next(error);
  }
});

const loginSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
  tenantSlug: z.string().trim().optional()
});

authRouter.post("/password-recovery/request", recoveryLimiter, async (request, response, next) => {
  try {
    const input = z.object({
      email: z.string().trim().email().transform((value) => value.toLowerCase())
    }).parse(request.body);
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (user && user.status === "ACTIVE" && !user.deletedAt) {
      const secret = randomBytes(32).toString("hex");
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: createHash("sha256").update(secret).digest("hex"),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000)
        }
      });
    }
    response.json(success({ message: "If the account exists, recovery instructions were sent." }));
  } catch (error) {
    next(error);
  }
});

authRouter.post("/password-recovery/reset", recoveryLimiter, async (request, response, next) => {
  try {
    const input = z.object({
      token: z.string().min(32).max(128),
      password: z.string().min(12).max(128)
    }).parse(request.body);
    const tokenHash = createHash("sha256").update(input.token).digest("hex");
    await prisma.$transaction(async (tx) => {
      const reset = await tx.passwordResetToken.findFirst({
        where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } }
      });
      if (!reset) throw new AppError("INVALID_RESET_TOKEN", "Reset token is invalid or expired.", 400);
      await tx.user.update({
        where: { id: reset.userId },
        data: { passwordHash: await argon2.hash(input.password), failedLoginCount: 0, lockoutUntil: null }
      });
      await tx.passwordResetToken.update({
        where: { id: reset.id },
        data: { usedAt: new Date() }
      });
      await tx.refreshToken.updateMany({
        where: { userId: reset.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: "password_reset" }
      });
    });
    response.json(success({ message: "Password updated." }));
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", loginLimiter, async (request, response, next) => {
  try {
    const input = loginSchema.parse(request.body);
    const attemptKey = loginAttemptKey(request, input.email);
    const now = Date.now();
    const attempt = loginAttempts.get(attemptKey);
    if (attempt && attempt.resetAt > now && attempt.count >= 5) {
      throw new AppError("LOGIN_RATE_LIMITED", "Too many login attempts. Try again later.", 429);
    }
    if (attempt && attempt.resetAt <= now) {
      loginAttempts.delete(attemptKey);
    }
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      include: {
        memberships: {
          where: { status: "ACTIVE" },
          include: { tenant: true }
        }
      }
    });
    if (!user || user.deletedAt || user.status !== "ACTIVE") {
      throw new AppError("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
    }
    if (user.lockoutUntil && user.lockoutUntil > new Date()) {
      throw new AppError("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
    }

    const validPassword = await argon2.verify(user.passwordHash, input.password);
    if (!validPassword) {
      const failedCount = user.failedLoginCount + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: failedCount,
          lockoutUntil: failedCount >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null
        }
      });
      const current = loginAttempts.get(attemptKey);
      loginAttempts.set(attemptKey, {
        count: (current?.count ?? 0) + 1,
        resetAt: now + 15 * 60 * 1000
      });
      throw new AppError("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockoutUntil: null }
    });
    loginAttempts.delete(attemptKey);

    if (!input.tenantSlug && user.memberships.length > 1) {
      response.status(409).json({
        success: false,
        error: {
          code: "TENANT_SELECTION_REQUIRED",
          message: "Select a tenant before signing in.",
          details: user.memberships.map((membership) => ({
            tenantId: membership.tenant.id,
            tenantSlug: membership.tenant.slug,
            tenantName: membership.tenant.name
          }))
        }
      });
      return;
    }
    const membership = input.tenantSlug
      ? user.memberships.find((item) => item.tenant.slug === input.tenantSlug) ?? null
      : user.memberships[0] ?? null;
    if (!membership || membership.tenant.status === "SUSPENDED" || membership.tenant.status === "CANCELLED") {
      throw new AppError("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
    }

    const accessToken = jwt.sign(
      { sub: user.id, membershipId: membership.id },
      env.JWT_ACCESS_SECRET,
      {
        expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions["expiresIn"],
        algorithm: "HS256",
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE
      }
    );
    const refreshSecret = randomBytes(48).toString("hex");
    const tokenHash = createHash("sha256").update(refreshSecret).digest("hex");
    const familyId = randomBytes(24).toString("hex");
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        membershipId: membership.id,
        familyId,
        sessionLabel: request.headers["user-agent"]?.slice(0, 191),
        tokenHash,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      }
    });
    setRefreshCookie(response, refreshSecret);
    setCsrfCookie(response);

    response.json(
      success({
        accessToken,
        tenant: { id: membership.tenant.id, name: membership.tenant.name, slug: membership.tenant.slug },
        user: { id: user.id, email: user.email, fullName: user.fullName }
      })
    );
  } catch (error) {
    next(error);
  }
});

authRouter.post("/refresh", refreshLimiter, async (request, response, next) => {
  try {
    const refreshSecret = readRefreshCookie(request);
    if (!refreshSecret) {
      throw new AppError("UNAUTHENTICATED", "Refresh token is missing.", 401);
    }
    const tokenHash = createHash("sha256").update(refreshSecret).digest("hex");
    const stored = await prisma.refreshToken.findFirst({
      where: { tokenHash },
      include: { user: true }
    });
    if (!stored || stored.revokedAt || stored.expiresAt <= new Date() ||
        stored.user.status !== "ACTIVE" || stored.user.deletedAt) {
      if (stored) {
        await prisma.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: "reuse_detected" }
        });
      }
      throw new AppError("UNAUTHENTICATED", "Refresh token is invalid or expired.", 401);
    }

    const membership = await prisma.tenantMembership.findFirst({
      where: { id: stored.membershipId, userId: stored.userId, status: "ACTIVE" }
    });
    if (!membership) {
      throw new AppError("UNAUTHENTICATED", "Membership is no longer active.", 401);
    }

    const accessToken = jwt.sign(
      { sub: stored.userId, membershipId: membership.id },
      env.JWT_ACCESS_SECRET,
      {
        expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions["expiresIn"],
        algorithm: "HS256",
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE
      }
    );
    const nextRefreshSecret = randomBytes(48).toString("hex");
    const nextTokenHash = createHash("sha256").update(nextRefreshSecret).digest("hex");
    await prisma.$transaction(async (tx) => {
      const consumed = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: "rotated" }
      });
      if (consumed.count !== 1) {
        await tx.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: "reuse_detected" }
        });
        throw new AppError("UNAUTHENTICATED", "Refresh token reuse detected.", 401);
      }
      await tx.refreshToken.create({
        data: {
          userId: stored.userId,
          membershipId: stored.membershipId,
          familyId: stored.familyId,
          tokenHash: nextTokenHash,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        }
      });
    });
    setRefreshCookie(response, nextRefreshSecret);
    setCsrfCookie(response);
    response.json(success({ accessToken }));
  } catch (error) {
    next(error);
  }
});

authRouter.post("/logout", requireAuth, async (request, response, next) => {
  try {
    const refreshSecret = readRefreshCookie(request);
    if (refreshSecret) {
      const tokenHash = createHash("sha256").update(refreshSecret).digest("hex");
      const stored = await prisma.refreshToken.findFirst({ where: { tokenHash } });
      if (stored) {
        await prisma.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: "session_logout" }
        });
      }
    }
    clearRefreshCookie(response);
    setCsrfCookie(response);
    response.status(204).send();
  } catch (error) {
    next(error);
  }
});

authRouter.post("/logout-all", requireAuth, async (request, response, next) => {
  try {
    await prisma.refreshToken.updateMany({
      where: { userId: request.authContext!.userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: "logout_all" }
    });
    clearRefreshCookie(response);
    setCsrfCookie(response);
    response.status(204).send();
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", requireAuth, async (request, response, next) => {
  try {
    const context = request.authContext!;
    const membership = await prisma.tenantMembership.findUnique({
      where: { id: context.membershipId },
      include: {
        tenant: true,
        user: true,
        roles: { include: { role: true } }
      }
    });
    if (!membership) {
      throw new AppError("UNAUTHENTICATED", "Membership was not found.", 401);
    }
    response.json(
      success({
        user: {
          id: membership.user.id,
          email: membership.user.email,
          fullName: membership.user.fullName
        },
        tenant: {
          id: membership.tenant.id,
          name: membership.tenant.name,
          slug: membership.tenant.slug
        },
        roles: membership.roles.map((item) => item.role.code),
        permissions: context.permissions,
        outletIds: context.outletIds
      })
    );
  } catch (error) {
    next(error);
  }
});
