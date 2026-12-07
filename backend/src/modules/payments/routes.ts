import { Router } from "express";
import { z } from "zod";
import { Decimal } from "@prisma/client/runtime/library";
import { Prisma } from "@prisma/client";
import { prisma } from "../../shared/prisma/client.js";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { AppError } from "../../shared/http/errors.js";
import { success } from "../../shared/http/responses.js";
import { ManualPaymentProvider } from "./provider.js";

export const paymentRouter = Router();
paymentRouter.use(requireAuth);
const paymentProvider = new ManualPaymentProvider();

const paymentSchema = z.object({
  amount: z.coerce.number().positive(),
  method: z.enum(["CASH", "BANK_TRANSFER", "QRIS"]),
  reference: z.string().trim().max(191).optional(),
  idempotencyKey: z.string().trim().min(8).max(191).optional()
});

const refundSchema = z.object({
  amount: z.coerce.number().positive(),
  reason: z.string().trim().min(2).max(191)
});

paymentRouter.get(
  "/orders/:orderId",
  requirePermission("payment:manage"),
  async (request, response, next) => {
    try {
      const context = request.authContext!;
      const order = await prisma.order.findFirst({
        where: {
          id: typeof request.params.orderId === "string" ? request.params.orderId : "",
          tenantId: context.tenantId,
          deletedAt: null
        },
        include: { payments: { include: { refunds: true } } }
      });
      if (!order) {
        throw new AppError("ORDER_NOT_FOUND", "Order was not found.", 404);
      }
      if (context.outletIds.length > 0 && !context.outletIds.includes(order.outletId)) {
        throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
      }
      response.json(success(order.payments));
    } catch (error) {
      next(error);
    }
  }
);

paymentRouter.post(
  "/orders/:orderId",
  requirePermission("payment:manage"),
  async (request, response, next) => {
    try {
      const input = paymentSchema.parse(request.body);
      const context = request.authContext!;
      const initiated = await paymentProvider.initiate({
        amount: input.amount.toFixed(4),
        reference: input.reference
      });
      const payment = await prisma.$transaction(async (tx) => {
        const order = await tx.order.findFirst({
          where: {
            id: typeof request.params.orderId === "string" ? request.params.orderId : "",
            tenantId: context.tenantId,
            deletedAt: null
          }
        });
        if (!order) {
          throw new AppError("ORDER_NOT_FOUND", "Order was not found.", 404);
        }
        if (context.outletIds.length > 0 && !context.outletIds.includes(order.outletId)) {
          throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
        }

        if (input.idempotencyKey) {
          const existing = await tx.payment.findUnique({
            where: {
              tenantId_idempotencyKey: {
                tenantId: context.tenantId,
                idempotencyKey: input.idempotencyKey
              }
            }
          });
          if (existing) return existing;
        }

        const outstanding = new Decimal(order.outstandingAmount.toString());
        if (new Decimal(input.amount).greaterThan(outstanding)) {
          throw new AppError("PAYMENT_AMOUNT_TOO_LARGE", "Payment exceeds the outstanding balance.", 422);
        }

        return tx.payment.create({
          data: {
            tenantId: context.tenantId,
            outletId: order.outletId,
            orderId: order.id,
            amount: input.amount.toFixed(4),
            method: input.method,
            status: "PENDING",
            reference: initiated.providerReference,
            confirmedAt: null,
            recordedByUserId: context.userId,
            idempotencyKey: input.idempotencyKey
          }
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      response.status(201).json(success(payment));
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error &&
        (error as { code?: string }).code === "P2034") {
        next(new AppError(
          "CONCURRENT_UPDATE_CONFLICT",
          "The resource changed concurrently. Retry the operation.",
          409
        ));
        return;
      }
      next(error);
    }
  }
);

paymentRouter.post(
  "/:paymentId/confirm",
  requirePermission("payment:manage"),
  async (request, response, next) => {
    try {
      const context = request.authContext!;
      const payment = await prisma.$transaction(async (tx) => {
        const existing = await tx.payment.findFirst({
          where: {
            id: typeof request.params.paymentId === "string" ? request.params.paymentId : "",
            tenantId: context.tenantId
          }
        });
        if (!existing) throw new AppError("PAYMENT_NOT_FOUND", "Payment was not found.", 404);
        if (context.outletIds.length > 0 && !context.outletIds.includes(existing.outletId)) {
          throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
        }
        if (existing.status === "CONFIRMED") return existing;
        if (existing.status !== "PENDING") {
          throw new AppError("PAYMENT_INVALID_STATE", "Payment cannot be confirmed.", 409);
        }

        const confirmed = await paymentProvider.confirm({
          providerReference: existing.reference ?? existing.id
        });
        if (confirmed.status !== "CONFIRMED") {
          throw new AppError("PAYMENT_NOT_CONFIRMED", "Provider did not confirm payment.", 422);
        }
        const order = await tx.order.findFirst({
          where: { id: existing.orderId, tenantId: context.tenantId }
        });
        if (!order) throw new AppError("ORDER_NOT_FOUND", "Order was not found.", 404);
        const outstanding = new Decimal(order.outstandingAmount.toString());
        const amount = new Decimal(existing.amount.toString());
        if (amount.greaterThan(outstanding)) {
          throw new AppError("PAYMENT_AMOUNT_TOO_LARGE", "Payment exceeds the outstanding balance.", 422);
        }
        const paidAmount = new Decimal(order.paidAmount.toString()).plus(amount);
        const remaining = new Decimal(order.totalAmount.toString()).minus(paidAmount);
        await tx.order.update({
          where: { id: order.id },
          data: {
            paidAmount: paidAmount.toFixed(4),
            outstandingAmount: remaining.isNegative() ? "0.0000" : remaining.toFixed(4),
            version: { increment: 1 }
          }
        });
        return tx.payment.update({
          where: { id: existing.id },
          data: {
            status: "CONFIRMED",
            confirmedAt: new Date(),
            version: { increment: 1 }
          }
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      response.json(success(payment));
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error &&
        (error as { code?: string }).code === "P2034") {
        next(new AppError("CONCURRENT_UPDATE_CONFLICT", "The resource changed concurrently.", 409));
        return;
      }
      next(error);
    }
  }
);

paymentRouter.post(
  "/:paymentId/refunds",
  requirePermission("payment:manage"),
  async (request, response, next) => {
    try {
      const input = refundSchema.parse(request.body);
      const context = request.authContext!;
      const refund = await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findFirst({
          where: {
            id: typeof request.params.paymentId === "string" ? request.params.paymentId : "",
            tenantId: context.tenantId
          },
          include: { refunds: true }
        });
        if (!payment) throw new AppError("PAYMENT_NOT_FOUND", "Payment was not found.", 404);
        if (context.outletIds.length > 0 && !context.outletIds.includes(payment.outletId)) {
          throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
        }
        if (payment.status !== "CONFIRMED") {
          throw new AppError("PAYMENT_NOT_REFUNDABLE", "Only confirmed payments can be refunded.", 409);
        }
        const alreadyRefunded = payment.refunds
          .filter((item) => item.status === "CONFIRMED" || item.status === "PENDING")
          .reduce((sum, item) => sum.plus(item.amount.toString()), new Decimal(0));
        const refundable = new Decimal(payment.amount.toString()).minus(alreadyRefunded);
        const amount = new Decimal(input.amount);
        if (amount.greaterThan(refundable)) {
          throw new AppError("REFUND_AMOUNT_TOO_LARGE", "Refund exceeds the refundable balance.", 422);
        }
        return tx.refund.create({
          data: {
            tenantId: context.tenantId,
            paymentId: payment.id,
            amount: amount.toFixed(4),
            reason: input.reason,
            status: "PENDING"
          }
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      response.status(201).json(success(refund));
    } catch (error) {
      next(error);
    }
  }
);

paymentRouter.post(
  "/refunds/:refundId/approve",
  requirePermission("payment:manage"),
  async (request, response, next) => {
    try {
      const context = request.authContext!;
      const refund = await prisma.$transaction(async (tx) => {
        const existing = await tx.refund.findFirst({
          where: {
            id: typeof request.params.refundId === "string" ? request.params.refundId : "",
            tenantId: context.tenantId
          },
          include: { payment: true }
        });
        if (!existing) throw new AppError("REFUND_NOT_FOUND", "Refund was not found.", 404);
        if (context.outletIds.length > 0 && !context.outletIds.includes(existing.payment.outletId)) {
          throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
        }
        if (existing.status === "CONFIRMED") return existing;
        if (existing.status !== "PENDING") {
          throw new AppError("REFUND_INVALID_STATE", "Refund cannot be approved.", 409);
        }
        const order = await tx.order.findFirst({
          where: { id: existing.payment.orderId, tenantId: context.tenantId }
        });
        if (!order) throw new AppError("ORDER_NOT_FOUND", "Order was not found.", 404);
        const paidAmount = new Decimal(order.paidAmount.toString()).minus(existing.amount.toString());
        const outstanding = new Decimal(order.totalAmount.toString()).minus(paidAmount);
        await tx.order.update({
          where: { id: order.id },
          data: {
            paidAmount: paidAmount.isNegative() ? "0.0000" : paidAmount.toFixed(4),
            outstandingAmount: outstanding.isNegative() ? "0.0000" : outstanding.toFixed(4),
            version: { increment: 1 }
          }
        });
        return tx.refund.update({
          where: { id: existing.id },
          data: {
            status: "CONFIRMED",
            confirmedAt: new Date(),
            approvedByUserId: context.userId,
            version: { increment: 1 }
          }
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      response.json(success(refund));
    } catch (error) {
      next(error);
    }
  }
);
