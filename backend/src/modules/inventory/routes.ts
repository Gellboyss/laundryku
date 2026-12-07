import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { AppError } from "../../shared/http/errors.js";
import { success } from "../../shared/http/responses.js";

export const inventoryRouter = Router();
inventoryRouter.use(requireAuth);

inventoryRouter.get("/items", requirePermission("inventory:manage"), async (request, response, next) => {
  try {
    const items = await prisma.inventoryItem.findMany({
      where: { tenantId: request.authContext!.tenantId, deletedAt: null },
      include: { category: true },
      orderBy: { name: "asc" }
    });
    response.json(success(items));
  } catch (error) {
    next(error);
  }
});

const itemSchema = z.object({
  categoryName: z.string().trim().min(2).max(191),
  code: z.string().trim().min(2).max(32).toUpperCase(),
  name: z.string().trim().min(2).max(191),
  unit: z.string().trim().min(1).max(32),
  minimumStock: z.coerce.number().nonnegative().default(0)
});

inventoryRouter.post("/items", requirePermission("inventory:manage"), async (request, response, next) => {
  try {
    const input = itemSchema.parse(request.body);
    const context = request.authContext!;
    const item = await prisma.$transaction(async (tx) => {
      let category = await tx.inventoryCategory.findFirst({
        where: { tenantId: context.tenantId, name: input.categoryName, deletedAt: null }
      });
      if (!category) {
        category = await tx.inventoryCategory.create({
          data: { tenantId: context.tenantId, name: input.categoryName }
        });
      }
      return tx.inventoryItem.create({
        data: {
          tenantId: context.tenantId,
          categoryId: category.id,
          code: input.code,
          name: input.name,
          unit: input.unit,
          minimumStock: input.minimumStock.toFixed(4)
        }
      });
    });
    response.status(201).json(success(item));
  } catch (error) {
    next(error);
  }
});

const movementSchema = z.object({
  outletId: z.string().min(1),
  itemId: z.string().min(1),
  type: z.enum(["STOCK_IN", "STOCK_OUT", "ADJUSTMENT"]),
  quantity: z.coerce.number().positive(),
  idempotencyKey: z.string().trim().min(8).max(191).optional(),
  referenceType: z.string().trim().max(64).optional(),
  referenceId: z.string().trim().max(191).optional()
});

inventoryRouter.post("/movements", requirePermission("inventory:manage"), async (request, response, next) => {
  try {
    const input = movementSchema.parse(request.body);
    const context = request.authContext!;
    if (context.outletIds.length > 0 && !context.outletIds.includes(input.outletId)) {
      throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
    }
    const transaction = await prisma.$transaction(async (tx) => {
      if (input.idempotencyKey) {
        const duplicate = await tx.stockTransaction.findFirst({
          where: {
            tenantId: context.tenantId,
            idempotencyKey: input.idempotencyKey
          }
        });
        if (duplicate) return duplicate;
      }
      const outlet = await tx.outlet.findFirst({
        where: { id: input.outletId, tenantId: context.tenantId, deletedAt: null }
      });
      if (!outlet) {
        throw new AppError("OUTLET_NOT_FOUND", "Outlet was not found.", 404);
      }
      const item = await tx.inventoryItem.findFirst({
        where: { id: input.itemId, tenantId: context.tenantId, deletedAt: null }
      });
      if (!item) {
        throw new AppError("INVENTORY_ITEM_NOT_FOUND", "Inventory item was not found.", 404);
      }
      const stock = await tx.stockLevel.findUnique({
        where: {
          tenantId_outletId_itemId: {
            tenantId: context.tenantId,
            outletId: input.outletId,
            itemId: input.itemId
          }
        }
      });
      const current = new Decimal(stock?.quantity.toString() ?? "0");
      const delta = input.type === "STOCK_OUT" ? -input.quantity : input.quantity;
      const balance =
        input.type === "ADJUSTMENT"
          ? new Decimal(input.quantity)
          : current.plus(delta);
      if (balance.isNegative()) {
        throw new AppError("NEGATIVE_STOCK", "The stock balance cannot be negative.", 422);
      }
      await tx.stockLevel.upsert({
        where: {
          tenantId_outletId_itemId: {
            tenantId: context.tenantId,
            outletId: input.outletId,
            itemId: input.itemId
          }
        },
        create: {
          tenantId: context.tenantId,
          outletId: input.outletId,
          itemId: input.itemId,
          quantity: balance.toFixed(4),
          version: 1
        },
        update: {
          quantity: balance.toFixed(4),
          version: { increment: 1 }
        }
      });
      return tx.stockTransaction.create({
        data: {
          tenantId: context.tenantId,
          outletId: input.outletId,
          itemId: input.itemId,
          type: input.type,
          quantityDelta:
            input.type === "ADJUSTMENT"
              ? balance.minus(current).toFixed(4)
              : delta.toFixed(4),
          balanceAfter: balance.toFixed(4),
          referenceType: input.referenceType,
          referenceId: input.referenceId,
          actingUserId: context.userId,
          idempotencyKey: input.idempotencyKey
        }
      });
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable
    });
    response.status(201).json(success(transaction));
  } catch (error) {
    next(error);
  }
});
