import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { AppError } from "../../shared/http/errors.js";
import { success } from "../../shared/http/responses.js";

export const customerRouter = Router();
customerRouter.use(requireAuth);

const customerSchema = z.object({
  code: z.string().trim().min(2).max(32).optional(),
  fullName: z.string().trim().min(2).max(191),
  phone: z.string().trim().min(5).max(32),
  email: z.string().trim().email().max(191).optional(),
  notes: z.string().trim().max(2000).optional(),
  outletId: z.string().min(1).optional()
});

customerRouter.get("/", requirePermission("customer:manage"), async (request, response, next) => {
  try {
    const context = request.authContext!;
    const search = typeof request.query.search === "string" ? request.query.search : undefined;
    const customers = await prisma.customer.findMany({
      where: {
        tenantId: context.tenantId,
        deletedAt: null,
        ...(search
          ? { OR: [{ fullName: { contains: search } }, { phone: { contains: search } }] }
          : {})
      },
      orderBy: { createdAt: "desc" },
      take: 100
    });
    response.json(success(customers));
  } catch (error) {
    next(error);
  }
});

customerRouter.post("/", requirePermission("customer:manage"), async (request, response, next) => {
  try {
    const input = customerSchema.parse(request.body);
    if (input.outletId && !request.authContext!.outletIds.includes(input.outletId)) {
      throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
    }
    if (input.outletId) {
      const outlet = await prisma.outlet.findFirst({
        where: { id: input.outletId, tenantId: request.authContext!.tenantId, deletedAt: null }
      });
      if (!outlet) {
        throw new AppError("OUTLET_NOT_FOUND", "Outlet was not found.", 404);
      }
    }
    const code =
      input.code ??
      `CUS-${Date.now().toString().slice(-8)}-${Math.floor(Math.random() * 1000)
        .toString()
        .padStart(3, "0")}`;
    const customer = await prisma.customer.create({
      data: { tenantId: request.authContext!.tenantId, ...input, code }
    });
    response.status(201).json(success(customer));
  } catch (error) {
    next(error);
  }
});

customerRouter.patch("/:customerId", requirePermission("customer:manage"), async (request, response, next) => {
  try {
    const input = customerSchema.partial().parse(request.body);
    const existing = await prisma.customer.findFirst({
      where: {
        id: typeof request.params.customerId === "string" ? request.params.customerId : "",
        tenantId: request.authContext!.tenantId,
        deletedAt: null
      }
    });
    if (!existing) {
      throw new AppError("CUSTOMER_NOT_FOUND", "Customer was not found.", 404);
    }
    if (input.outletId) {
      if (!request.authContext!.outletIds.includes(input.outletId)) {
        throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
      }
      const outlet = await prisma.outlet.findFirst({
        where: {
          id: input.outletId,
          tenantId: request.authContext!.tenantId,
          deletedAt: null
        }
      });
      if (!outlet) {
        throw new AppError("OUTLET_NOT_FOUND", "Outlet was not found.", 404);
      }
    }
    const customer = await prisma.customer.update({
      where: { id: existing.id },
      data: input
    });
    response.json(success(customer));
  } catch (error) {
    next(error);
  }
});
