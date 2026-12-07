import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { AppError } from "../../shared/http/errors.js";
import { success } from "../../shared/http/responses.js";

export const outletRouter = Router();
outletRouter.use(requireAuth);

const outletSchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
  name: z.string().trim().min(2).max(191),
  address: z.string().trim().max(191).optional(),
  phone: z.string().trim().max(32).optional()
});

outletRouter.get("/", requirePermission("outlet:manage"), async (request, response, next) => {
  try {
    const outlets = await prisma.outlet.findMany({
      where: { tenantId: request.authContext!.tenantId, deletedAt: null },
      orderBy: { name: "asc" }
    });
    response.json(success(outlets));
  } catch (error) {
    next(error);
  }
});

outletRouter.post("/", requirePermission("outlet:manage"), async (request, response, next) => {
  try {
    const input = outletSchema.parse(request.body);
    const outlet = await prisma.outlet.create({
      data: { tenantId: request.authContext!.tenantId, ...input }
    });
    response.status(201).json(success(outlet));
  } catch (error) {
    next(error);
  }
});

outletRouter.patch("/:outletId", requirePermission("outlet:manage"), async (request, response, next) => {
  try {
    const input = outletSchema.partial().parse(request.body);
    const existing = await prisma.outlet.findFirst({
      where: {
        id: typeof request.params.outletId === "string" ? request.params.outletId : "",
        tenantId: request.authContext!.tenantId,
        deletedAt: null
      }
    });
    if (!existing) {
      throw new AppError("OUTLET_NOT_FOUND", "Outlet was not found.", 404);
    }
    const outlet = await prisma.outlet.update({
      where: { id: existing.id },
      data: input
    });
    response.json(success(outlet));
  } catch (error) {
    next(error);
  }
});
