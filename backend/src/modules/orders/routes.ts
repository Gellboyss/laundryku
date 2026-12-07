import { Router } from "express";
import { randomBytes } from "node:crypto";
import { Decimal } from "@prisma/client/runtime/library";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { AppError } from "../../shared/http/errors.js";
import { success } from "../../shared/http/responses.js";

export const orderRouter = Router();
orderRouter.use(requireAuth);

const createOrderSchema = z.object({
  outletId: z.string().min(1),
  customerId: z.string().min(1),
  lines: z.array(z.object({
    serviceId: z.string().min(1),
    quantity: z.coerce.number().nonnegative().default(0),
    weight: z.coerce.number().nonnegative().default(0)
  })).min(1),
  discountAmount: z.coerce.number().nonnegative().default(0),
  additionalChargeAmount: z.coerce.number().nonnegative().default(0),
  taxAmount: z.coerce.number().nonnegative().default(0),
  notes: z.string().trim().max(2000).optional()
});

function toDecimal(value: number | string) {
  return value.toString();
}

orderRouter.get("/", requirePermission("order:manage"), async (request, response, next) => {
  try {
    const context = request.authContext!;
    const outletId = typeof request.query.outletId === "string" ? request.query.outletId : undefined;
    if (outletId && context.outletIds.length > 0 && !context.outletIds.includes(outletId)) {
      throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
    }
    const orders = await prisma.order.findMany({
      where: {
        tenantId: context.tenantId,
        deletedAt: null,
        ...(outletId
          ? { outletId }
          : context.outletIds.length > 0
            ? { outletId: { in: context.outletIds } }
            : {})
      },
      include: { customer: true, outlet: true, lines: true },
      orderBy: { receivedAt: "desc" },
      take: 100
    });
    response.json(success(orders));
  } catch (error) {
    next(error);
  }
});

orderRouter.post("/", requirePermission("order:manage"), async (request, response, next) => {
  try {
    const input = createOrderSchema.parse(request.body);
    const context = request.authContext!;
    if (context.outletIds.length > 0 && !context.outletIds.includes(input.outletId)) {
      throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
    }

    const order = await prisma.$transaction(async (tx) => {
      const outlet = await tx.outlet.findFirst({
        where: { id: input.outletId, tenantId: context.tenantId, deletedAt: null }
      });
      if (!outlet) {
        throw new AppError("OUTLET_NOT_FOUND", "Outlet was not found.", 404);
      }
      const customer = await tx.customer.findFirst({
        where: { id: input.customerId, tenantId: context.tenantId, deletedAt: null }
      });
      if (!customer) {
        throw new AppError("CUSTOMER_NOT_FOUND", "Customer was not found.", 404);
      }

      let subtotal = new Decimal(0);
      const calculatedLines: Array<{
        tenantId: string;
        serviceId: string;
        serviceNameSnapshot: string;
        pricingModeSnapshot: "WEIGHT" | "ITEM";
        quantity: string;
        weight: string;
        unitPriceSnapshot: string;
        lineTotal: string;
      }> = [];

      for (const line of input.lines) {
        const service = await tx.service.findFirst({
          where: { id: line.serviceId, tenantId: context.tenantId, deletedAt: null, isAvailable: true }
        });
        if (!service) {
          throw new AppError("SERVICE_NOT_FOUND", "One or more services are unavailable.", 404);
        }
        const override = await tx.outletService.findUnique({
          where: { outletId_serviceId: { outletId: input.outletId, serviceId: service.id } }
        });
        if (override && !override.isAvailable) {
          throw new AppError("SERVICE_NOT_AVAILABLE", "The service is unavailable at this outlet.", 422);
        }
        const unitPrice = new Decimal((override?.unitPrice ?? service.unitPrice).toString());
        if (service.pricingMode === "WEIGHT") {
          if (new Decimal(line.weight).lessThan(new Decimal(service.minimumWeight.toString()))) {
            throw new AppError("MINIMUM_WEIGHT", "The minimum service weight was not met.", 422);
          }
          const lineTotal = new Decimal(line.weight).mul(unitPrice);
          subtotal = subtotal.plus(lineTotal);
          calculatedLines.push({
            tenantId: context.tenantId,
            serviceId: service.id,
            serviceNameSnapshot: service.name,
            pricingModeSnapshot: service.pricingMode,
            quantity: "0",
            weight: toDecimal(line.weight),
            unitPriceSnapshot: unitPrice.toFixed(4),
            lineTotal: lineTotal.toFixed(4)
          });
        } else {
          if (line.quantity <= 0) {
            throw new AppError("INVALID_QUANTITY", "Item quantity must be greater than zero.", 422);
          }
          const lineTotal = new Decimal(line.quantity).mul(unitPrice);
          subtotal = subtotal.plus(lineTotal);
          calculatedLines.push({
            tenantId: context.tenantId,
            serviceId: service.id,
            serviceNameSnapshot: service.name,
            pricingModeSnapshot: service.pricingMode,
            quantity: toDecimal(line.quantity),
            weight: "0",
            unitPriceSnapshot: unitPrice.toFixed(4),
            lineTotal: lineTotal.toFixed(4)
          });
        }
      }

      const totalAmount = subtotal
        .minus(new Decimal(input.discountAmount))
        .plus(new Decimal(input.additionalChargeAmount))
        .plus(new Decimal(input.taxAmount));
      if (totalAmount.isNegative()) {
        throw new AppError("INVALID_AMOUNT", "The final order amount cannot be negative.", 422);
      }
      const orderNumber = `LK-${Date.now().toString().slice(-8)}-${randomBytes(2).toString("hex").toUpperCase()}`;

      const created = await tx.order.create({
        data: {
          tenantId: context.tenantId,
          outletId: outlet.id,
          customerId: customer.id,
          orderNumber,
          subtotal: subtotal.toFixed(4),
          discountAmount: new Decimal(input.discountAmount).toFixed(4),
          additionalChargeAmount: new Decimal(input.additionalChargeAmount).toFixed(4),
          taxAmount: new Decimal(input.taxAmount).toFixed(4),
          totalAmount: totalAmount.toFixed(4),
          outstandingAmount: totalAmount.toFixed(4),
          notes: input.notes,
          lines: { create: calculatedLines }
        },
        include: { lines: true, customer: true, outlet: true }
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    response.status(201).json(success(order));
  } catch (error) {
    next(error);
  }
});

const transitionSchema = z.object({
  status: z.enum([
    "SORTING",
    "WASHING",
    "DRYING",
    "IRONING",
    "QUALITY_CONTROL",
    "PACKAGING",
    "READY_FOR_PICKUP",
    "COMPLETED",
    "CANCELLED"
  ]),
  notes: z.string().trim().max(2000).optional(),
  expectedVersion: z.coerce.number().int().nonnegative().optional()
});

export const allowedTransitions: Record<string, string[]> = {
  ORDER_RECEIVED: ["SORTING", "CANCELLED"],
  SORTING: ["WASHING", "CANCELLED"],
  WASHING: ["DRYING", "SORTING", "CANCELLED"],
  DRYING: ["IRONING", "WASHING", "CANCELLED"],
  IRONING: ["QUALITY_CONTROL", "DRYING", "CANCELLED"],
  QUALITY_CONTROL: ["PACKAGING", "IRONING", "CANCELLED"],
  PACKAGING: ["READY_FOR_PICKUP", "QUALITY_CONTROL", "CANCELLED"],
  READY_FOR_PICKUP: ["COMPLETED", "PACKAGING", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: []
};

orderRouter.post("/:orderId/transitions", requirePermission("operation:manage"), async (request, response, next) => {
  try {
    const input = transitionSchema.parse(request.body);
    const context = request.authContext!;
    const order = await prisma.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: {
          id: typeof request.params.orderId === "string" ? request.params.orderId : "",
          tenantId: context.tenantId,
          deletedAt: null
        }
      });
      if (!existing) {
        throw new AppError("ORDER_NOT_FOUND", "Order was not found.", 404);
      }
      if (context.outletIds.length > 0 && !context.outletIds.includes(existing.outletId)) {
        throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
      }
      if (!allowedTransitions[existing.status].includes(input.status)) {
        throw new AppError("ORDER_INVALID_TRANSITION", "The requested status transition is not allowed.", 409);
      }
      if (input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
        throw new AppError("STALE_ORDER", "The order changed. Refresh and retry.", 409);
      }
      const updated = await tx.order.updateMany({
        where: {
          id: existing.id,
          tenantId: context.tenantId,
          status: existing.status,
          version: existing.version
        },
        data: {
          status: input.status,
          completedAt: input.status === "COMPLETED" ? new Date() : undefined,
          version: { increment: 1 }
        }
      });
      if (updated.count !== 1) {
        throw new AppError("STALE_ORDER", "The order changed. Refresh and retry.", 409);
      }
      await tx.orderStatusHistory.create({
        data: {
          tenantId: context.tenantId,
          orderId: existing.id,
          fromStatus: existing.status,
          toStatus: input.status,
          actingUserId: context.userId,
          notes: input.notes
        }
      });
      return tx.order.findUniqueOrThrow({
        where: { id: existing.id },
        include: { statusHistory: true, lines: true }
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    response.json(success(order));
  } catch (error) {
    next(error);
  }
});
