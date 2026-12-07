import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { AppError } from "../../shared/http/errors.js";
import { success } from "../../shared/http/responses.js";

export const subscriptionRouter = Router();
subscriptionRouter.use(requireAuth);

subscriptionRouter.get("/plans", requirePermission("subscription:manage"), async (_request, response, next) => {
  try {
    const plans = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPrice: "asc" }
    });
    response.json(success(plans));
  } catch (error) {
    next(error);
  }
});

const subscriptionSchema = z.object({
  planId: z.string().min(1),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
  startsAt: z.coerce.date().optional()
});

subscriptionRouter.get("/current", requirePermission("subscription:manage"), async (request, response, next) => {
  try {
    const subscription = await prisma.subscription.findFirst({
      where: { tenantId: request.authContext!.tenantId },
      include: { plan: true },
      orderBy: { createdAt: "desc" }
    });
    response.json(success(subscription));
  } catch (error) {
    next(error);
  }
});

subscriptionRouter.put("/current", requirePermission("subscription:manage"), async (request, response, next) => {
  try {
    const input = subscriptionSchema.parse(request.body);
    const plan = await prisma.subscriptionPlan.findFirst({
      where: { id: input.planId, isActive: true }
    });
    if (!plan) {
      throw new AppError("PLAN_NOT_FOUND", "Subscription plan was not found.", 404);
    }
    const startsAt = input.startsAt ?? new Date();
    const expiresAt = new Date(startsAt);
    if (input.billingCycle === "ANNUAL") {
      expiresAt.setFullYear(expiresAt.getFullYear() + 1);
    } else {
      expiresAt.setMonth(expiresAt.getMonth() + 1);
    }
    const subscription = await prisma.subscription.create({
      data: {
        tenantId: request.authContext!.tenantId,
        planId: plan.id,
        status: "ACTIVE",
        billingCycle: input.billingCycle,
        startsAt,
        expiresAt
      },
      include: { plan: true }
    });
    response.status(201).json(success(subscription));
  } catch (error) {
    next(error);
  }
});
