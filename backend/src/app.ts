import cors from "cors";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { randomUUID } from "node:crypto";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { errorHandler } from "./shared/http/error-handler.js";
import { success } from "./shared/http/responses.js";
import { authRouter } from "./modules/auth/routes.js";
import { tenantRouter } from "./modules/tenants/routes.js";
import { outletRouter } from "./modules/outlets/routes.js";
import { customerRouter } from "./modules/customers/routes.js";
import { serviceRouter } from "./modules/services/routes.js";
import { orderRouter } from "./modules/orders/routes.js";
import { paymentRouter } from "./modules/payments/routes.js";
import { inventoryRouter } from "./modules/inventory/routes.js";
import { purchasingRouter } from "./modules/purchasing/routes.js";
import { financeRouter } from "./modules/finance/routes.js";
import { crmRouter } from "./modules/crm/routes.js";
import { reportingRouter } from "./modules/reporting/routes.js";
import { subscriptionRouter } from "./modules/subscriptions/routes.js";
import { prisma } from "./shared/prisma/client.js";
import { requireCsrf } from "./shared/auth/cookies.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use((request, response, next) => {
    const existing = request.headers["x-correlation-id"];
    const correlationId =
      typeof existing === "string" && existing.length > 0 ? existing : randomUUID();
    response.setHeader("x-correlation-id", correlationId);
    response.on("finish", () => {
      logger.info(
        {
          correlationId,
          method: request.method,
          path: request.originalUrl,
          statusCode: response.statusCode
        },
        "HTTP request completed"
      );
    });
    next();
  });
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE"]
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(requireCsrf());

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/tenants", tenantRouter);
  app.use("/api/v1/outlets", outletRouter);
  app.use("/api/v1/customers", customerRouter);
  app.use("/api/v1/services", serviceRouter);
  app.use("/api/v1/orders", orderRouter);
  app.use("/api/v1/payments", paymentRouter);
  app.use("/api/v1/inventory", inventoryRouter);
  app.use("/api/v1/purchasing", purchasingRouter);
  app.use("/api/v1/finance", financeRouter);
  app.use("/api/v1/crm", crmRouter);
  app.use("/api/v1/reports", reportingRouter);
  app.use("/api/v1/subscriptions", subscriptionRouter);

  app.get("/api/v1/health", (_request, response) => {
    response.status(200).json(
      success({
        status: "ok",
        timestamp: new Date().toISOString()
      })
    );
  });

  app.get("/api/v1/ready", async (_request, response, next) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      response.status(200).json(
        success({
          status: "ready",
          database: "connected",
          timestamp: new Date().toISOString()
        })
      );
    } catch (error) {
      next(error);
    }
  });

  app.use((_request, response) => {
    response.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "The requested resource was not found."
      }
    });
  });

  app.use(errorHandler);
  return app;
}
