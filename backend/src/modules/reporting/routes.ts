import { Router } from "express";
import { prisma } from "../../shared/prisma/client.js";
import { Decimal } from "@prisma/client/runtime/library";
import { requireAuth, requirePermission } from "../../shared/auth/middleware.js";
import { success } from "../../shared/http/responses.js";

export const reportingRouter = Router();
reportingRouter.use(requireAuth);

reportingRouter.get("/summary", requirePermission("report:view"), async (request, response, next) => {
  try {
    const context = request.authContext!;
    const outletId =
      typeof request.query.outletId === "string" ? request.query.outletId : undefined;
    if (outletId && context.outletIds.length > 0 && !context.outletIds.includes(outletId)) {
      response.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "The outlet is outside your assigned scope." }
      });
      return;
    }
    const scope = {
      tenantId: context.tenantId,
      ...(outletId
        ? { outletId }
        : context.outletIds.length > 0
          ? { outletId: { in: context.outletIds } }
          : {})
    };
    const [orders, payments, outstanding] = await Promise.all([
      prisma.order.findMany({
        where: { ...scope, deletedAt: null },
        select: { totalAmount: true, receivedAt: true }
      }),
      prisma.payment.aggregate({
        where: {
          tenantId: context.tenantId,
          status: "CONFIRMED",
          ...(outletId ? { outletId } : {}),
          ...(context.outletIds.length > 0 ? { outletId: { in: context.outletIds } } : {})
        },
        _sum: { amount: true }
      }),
      prisma.order.aggregate({
        where: { ...scope, deletedAt: null },
        _sum: { outstandingAmount: true }
      })
    ]);
    const revenue = orders.reduce(
      (sum, order) => sum.plus(order.totalAmount.toString()),
      new Decimal(0)
    );
    response.json(success({
      totalOrders: orders.length,
      averageOrderValue: orders.length
        ? revenue.div(orders.length).toFixed(4)
        : "0.0000",
      confirmedPayments: payments._sum.amount?.toString() ?? "0",
      outstandingPayments: outstanding._sum.outstandingAmount?.toString() ?? "0",
      revenue: revenue.toFixed(4)
    }));
  } catch (error) {
    next(error);
  }
});
