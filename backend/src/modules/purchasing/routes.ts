import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { AppError } from "../../shared/http/errors.js";
import { success } from "../../shared/http/responses.js";

export const purchasingRouter = Router();
purchasingRouter.use(requireAuth);

purchasingRouter.get("/suppliers", requirePermission("purchasing:manage"), async (request, response, next) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      where: { tenantId: request.authContext!.tenantId, deletedAt: null },
      orderBy: { name: "asc" }
    });
    response.json(success(suppliers));
  } catch (error) {
    next(error);
  }
});

const supplierSchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
  name: z.string().trim().min(2).max(191),
  phone: z.string().trim().max(32).optional(),
  email: z.string().trim().email().optional(),
  address: z.string().trim().max(191).optional()
});

purchasingRouter.post("/suppliers", requirePermission("purchasing:manage"), async (request, response, next) => {
  try {
    const supplier = await prisma.supplier.create({
      data: { tenantId: request.authContext!.tenantId, ...supplierSchema.parse(request.body) }
    });
    response.status(201).json(success(supplier));
  } catch (error) {
    next(error);
  }
});

const purchaseSchema = z.object({
  outletId: z.string().min(1),
  supplierId: z.string().min(1),
  poNumber: z.string().trim().min(2).max(32),
  notes: z.string().trim().max(2000).optional(),
  lines: z.array(z.object({
    itemId: z.string().min(1),
    quantity: z.coerce.number().positive(),
    unitCost: z.coerce.number().nonnegative()
  })).min(1)
});

purchasingRouter.post("/orders", requirePermission("purchasing:manage"), async (request, response, next) => {
  try {
    const input = purchaseSchema.parse(request.body);
    const context = request.authContext!;
    if (context.outletIds.length > 0 && !context.outletIds.includes(input.outletId)) {
      throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
    }
    const order = await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findFirst({
        where: { id: input.supplierId, tenantId: context.tenantId, deletedAt: null }
      });
      if (!supplier) throw new AppError("SUPPLIER_NOT_FOUND", "Supplier was not found.", 404);

      for (const line of input.lines) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: line.itemId, tenantId: context.tenantId, deletedAt: null }
        });
        if (!item) throw new AppError("INVENTORY_ITEM_NOT_FOUND", "Inventory item was not found.", 404);
      }
      const total = input.lines.reduce(
        (sum, line) => sum.plus(new Decimal(line.quantity).mul(line.unitCost)),
        new Decimal(0)
      );
      return tx.purchaseOrder.create({
        data: {
          tenantId: context.tenantId,
          outletId: input.outletId,
          supplierId: supplier.id,
          poNumber: input.poNumber,
          notes: input.notes,
          totalAmount: total.toFixed(4),
          status: "DRAFT",
          lines: {
            create: input.lines.map((line) => ({
              tenantId: context.tenantId,
              itemId: line.itemId,
              quantity: line.quantity.toFixed(4),
              unitCost: line.unitCost.toFixed(4),
              lineTotal: new Decimal(line.quantity).mul(line.unitCost).toFixed(4)
            }))
          }
        },
        include: { lines: true }
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    response.status(201).json(success(order));
  } catch (error) {
    next(error);
  }
});

const receiptSchema = z.object({
  purchaseOrderId: z.string().min(1),
  outletId: z.string().min(1),
  receiptNumber: z.string().trim().min(2).max(64),
  supplierInvoiceReference: z.string().trim().max(191).optional(),
  idempotencyKey: z.string().trim().min(8).max(191).optional(),
  notes: z.string().trim().max(2000).optional(),
  lines: z.array(z.object({
    purchaseOrderLineId: z.string().min(1),
    quantityReceived: z.coerce.number().positive(),
    discrepancyNotes: z.string().trim().max(2000).optional()
  })).min(1)
});

purchasingRouter.post("/receipts", requirePermission("purchasing:manage"), async (request, response, next) => {
  try {
    const input = receiptSchema.parse(request.body);
    const context = request.authContext!;
    if (context.outletIds.length > 0 && !context.outletIds.includes(input.outletId)) {
      throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
    }
    const result = await prisma.$transaction(async (tx) => {
      if (input.idempotencyKey) {
        const duplicate = await tx.goodsReceipt.findFirst({
          where: { tenantId: context.tenantId, receiptNumber: input.idempotencyKey }
        });
        if (duplicate) return duplicate;
      }
      const purchaseOrder = await tx.purchaseOrder.findFirst({
        where: {
          id: input.purchaseOrderId,
          tenantId: context.tenantId,
          outletId: input.outletId
        },
        include: { lines: true }
      });
      if (!purchaseOrder) throw new AppError("PURCHASE_ORDER_NOT_FOUND", "Purchase order was not found.", 404);
      if (purchaseOrder.status === "CANCELLED") {
        throw new AppError("PURCHASE_ORDER_CANCELLED", "Cancelled orders cannot receive goods.", 409);
      }

      const receivedBefore = await tx.goodsReceipt.findMany({
        where: { tenantId: context.tenantId, purchaseOrderId: purchaseOrder.id },
        include: { lines: true }
      });
      const receivedTotals = new Map<string, Decimal>();
      for (const receipt of receivedBefore) {
        for (const line of receipt.lines) {
          receivedTotals.set(
            line.purchaseOrderLineId,
            (receivedTotals.get(line.purchaseOrderLineId) ?? new Decimal(0))
              .plus(line.quantityReceived.toString())
          );
        }
      }

      const receipt = await tx.goodsReceipt.create({
        data: {
          tenantId: context.tenantId,
          outletId: input.outletId,
          purchaseOrderId: purchaseOrder.id,
          receiptNumber: input.idempotencyKey ?? input.receiptNumber,
          supplierInvoiceReference: input.supplierInvoiceReference,
          receivedByUserId: context.userId,
          notes: input.notes
        }
      });

      for (const line of input.lines) {
        const purchaseLine = purchaseOrder.lines.find((item) => item.id === line.purchaseOrderLineId);
        if (!purchaseLine) throw new AppError("PURCHASE_ORDER_LINE_NOT_FOUND", "Purchase order line was not found.", 404);
        if (purchaseLine.tenantId !== context.tenantId) {
          throw new AppError("FORBIDDEN", "The purchase line belongs to another tenant.", 403);
        }

        const alreadyReceived = receivedTotals.get(purchaseLine.id) ?? new Decimal(0);
        const quantityReceived = new Decimal(line.quantityReceived);
        if (alreadyReceived.plus(quantityReceived).greaterThan(purchaseLine.quantity.toString())) {
          throw new AppError("RECEIPT_QUANTITY_EXCEEDED", "Received quantity exceeds ordered quantity.", 422);
        }

        await tx.goodsReceiptLine.create({
          data: {
            tenantId: context.tenantId,
            goodsReceiptId: receipt.id,
            purchaseOrderLineId: purchaseLine.id,
            itemId: purchaseLine.itemId,
            quantityReceived: quantityReceived.toFixed(4),
            discrepancyNotes: line.discrepancyNotes
          }
        });
        const stock = await tx.stockLevel.findUnique({
          where: {
            tenantId_outletId_itemId: {
              tenantId: context.tenantId,
              outletId: input.outletId,
              itemId: purchaseLine.itemId
            }
          }
        });
        const balance = (stock ? new Decimal(stock.quantity.toString()) : new Decimal(0)).plus(quantityReceived);
        await tx.stockLevel.upsert({
          where: {
            tenantId_outletId_itemId: {
              tenantId: context.tenantId,
              outletId: input.outletId,
              itemId: purchaseLine.itemId
            }
          },
          create: {
            tenantId: context.tenantId,
            outletId: input.outletId,
            itemId: purchaseLine.itemId,
            quantity: balance.toFixed(4),
            version: 1
          },
          update: { quantity: balance.toFixed(4), version: { increment: 1 } }
        });
        await tx.stockTransaction.create({
          data: {
            tenantId: context.tenantId,
            outletId: input.outletId,
            itemId: purchaseLine.itemId,
            type: "RECEIVING",
            quantityDelta: quantityReceived.toFixed(4),
            balanceAfter: balance.toFixed(4),
            referenceType: "GOODS_RECEIPT",
            referenceId: receipt.id,
            actingUserId: context.userId,
            idempotencyKey: input.idempotencyKey ? `${input.idempotencyKey}:${purchaseLine.id}` : null
          }
        });
      }

      await tx.purchaseOrder.update({
        where: { id: purchaseOrder.id },
        data: { status: "RECEIVED" }
      });
      await tx.auditLog.create({
        data: {
          tenantId: context.tenantId,
          outletId: input.outletId,
          actorUserId: context.userId,
          action: "GOODS_RECEIVED",
          entityType: "GoodsReceipt",
          entityId: receipt.id,
          afterState: { purchaseOrderId: purchaseOrder.id, lineCount: input.lines.length },
          correlationId: typeof request.headers["x-correlation-id"] === "string"
            ? request.headers["x-correlation-id"]
            : "unknown"
        }
      });
      return tx.goodsReceipt.findUnique({
        where: { id: receipt.id },
        include: { lines: true }
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    response.status(201).json(success(result));
  } catch (error) {
    next(error);
  }
});
