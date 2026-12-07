import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { success } from "../../shared/http/responses.js";

export const crmRouter = Router();
crmRouter.use(requireAuth);

const promotionSchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
  name: z.string().trim().min(2).max(191),
  discountAmount: z.coerce.number().nonnegative(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  isActive: z.boolean().default(true)
});

crmRouter.get("/promotions", requirePermission("crm:manage"), async (request, response, next) => {
  try {
    const promotions = await prisma.promotion.findMany({
      where: { tenantId: request.authContext!.tenantId, deletedAt: null },
      orderBy: { startsAt: "desc" }
    });
    response.json(success(promotions));
  } catch (error) {
    next(error);
  }
});

crmRouter.post("/promotions", requirePermission("crm:manage"), async (request, response, next) => {
  try {
    const input = promotionSchema.parse(request.body);
    const promotion = await prisma.promotion.create({
      data: {
        tenantId: request.authContext!.tenantId,
        code: input.code,
        name: input.name,
        discountAmount: input.discountAmount.toFixed(4),
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        isActive: input.isActive
      }
    });
    response.status(201).json(success(promotion));
  } catch (error) {
    next(error);
  }
});
