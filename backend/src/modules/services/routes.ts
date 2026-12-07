import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { AppError } from "../../shared/http/errors.js";
import { success } from "../../shared/http/responses.js";

export const serviceRouter = Router();
serviceRouter.use(requireAuth);

const serviceSchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
  name: z.string().trim().min(2).max(191),
  pricingMode: z.enum(["WEIGHT", "ITEM"]),
  unitPrice: z.coerce.number().nonnegative(),
  minimumWeight: z.coerce.number().nonnegative().default(0),
  estimatedMinutes: z.coerce.number().int().positive(),
  isAvailable: z.boolean().default(true)
});

serviceRouter.get("/", requirePermission("service:manage"), async (request, response, next) => {
  try {
    const services = await prisma.service.findMany({
      where: { tenantId: request.authContext!.tenantId, deletedAt: null },
      orderBy: { name: "asc" }
    });
    response.json(success(services));
  } catch (error) {
    next(error);
  }
});

serviceRouter.post("/", requirePermission("service:manage"), async (request, response, next) => {
  try {
    const input = serviceSchema.parse(request.body);
    const service = await prisma.service.create({
      data: { tenantId: request.authContext!.tenantId, ...input }
    });
    response.status(201).json(success(service));
  } catch (error) {
    next(error);
  }
});

serviceRouter.patch("/:serviceId", requirePermission("service:manage"), async (request, response, next) => {
  try {
    const input = serviceSchema.partial().parse(request.body);
    const existing = await prisma.service.findFirst({
      where: {
        id: typeof request.params.serviceId === "string" ? request.params.serviceId : "",
        tenantId: request.authContext!.tenantId,
        deletedAt: null
      }
    });
    if (!existing) {
      throw new AppError("SERVICE_NOT_FOUND", "Service was not found.", 404);
    }
    const service = await prisma.service.update({
      where: { id: existing.id },
      data: input
    });
    response.json(success(service));
  } catch (error) {
    next(error);
  }
});
