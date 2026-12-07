import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { success } from "../../shared/http/responses.js";

export const financeRouter = Router();
financeRouter.use(requireAuth);

const entrySchema = z.object({
  outletId: z.string().optional(),
  entryType: z.enum(["INCOME", "EXPENSE"]),
  category: z.string().trim().min(2).max(191),
  amount: z.coerce.number().positive(),
  currencyCode: z.string().length(3).default("IDR"),
  referenceType: z.string().trim().max(64).optional(),
  referenceId: z.string().trim().max(191).optional(),
  description: z.string().trim().max(2000).optional(),
  occurredAt: z.coerce.date().optional()
});

financeRouter.get("/entries", requirePermission("finance:manage"), async (request, response, next) => {
  try {
    const entries = await prisma.financeEntry.findMany({
      where: { tenantId: request.authContext!.tenantId },
      orderBy: { occurredAt: "desc" },
      take: 200
    });
    response.json(success(entries));
  } catch (error) {
    next(error);
  }
});

financeRouter.post("/entries", requirePermission("finance:manage"), async (request, response, next) => {
  try {
    const input = entrySchema.parse(request.body);
    const entry = await prisma.financeEntry.create({
      data: {
        tenantId: request.authContext!.tenantId,
        outletId: input.outletId,
        entryType: input.entryType,
        category: input.category,
        amount: input.amount.toFixed(4),
        currencyCode: input.currencyCode,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        description: input.description,
        occurredAt: input.occurredAt
      }
    });
    response.status(201).json(success(entry));
  } catch (error) {
    next(error);
  }
});
