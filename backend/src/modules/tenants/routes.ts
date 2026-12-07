import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { success } from "../../shared/http/responses.js";

export const tenantRouter = Router();

tenantRouter.use(requireAuth);

tenantRouter.get("/me", requirePermission("tenant:manage"), async (request, response, next) => {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: request.authContext!.tenantId }
    });
    response.json(success(tenant));
  } catch (error) {
    next(error);
  }
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(191).optional(),
  currencyCode: z.string().length(3).optional(),
  timezone: z.string().min(1).max(191).optional()
});

tenantRouter.patch("/me", requirePermission("tenant:manage"), async (request, response, next) => {
  try {
    const input = profileSchema.parse(request.body);
    const tenant = await prisma.tenant.update({
      where: { id: request.authContext!.tenantId },
      data: input
    });
    response.json(success(tenant));
  } catch (error) {
    next(error);
  }
});
