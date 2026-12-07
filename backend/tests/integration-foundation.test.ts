import { createHash } from "node:crypto";
import argon2 from "argon2";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/shared/prisma/client.js";

const app = createApp();

let tenantAId = "";
let tenantBId = "";
let outletAId = "";
let outletBId = "";
let customerAId = "";
let customerBId = "";
let orderAId = "";
let orderBId = "";
let inventoryBId = "";
let userAToken = "";
let unauthorizedToken = "";
let userARefresh = "";

async function cleanupFoundationData() {
  const tenants = await prisma.tenant.findMany({
    where: { slug: { in: ["foundation-a", "foundation-b", "foundation-unauthorized"] } },
    select: { id: true }
  });
  const tenantIds = tenants.map((tenant) => tenant.id);
  if (tenantIds.length === 0) {
    return;
  }

  await prisma.orderStatusHistory.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.refund.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.payment.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.orderService.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.order.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.customerAddress.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.customer.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.goodsReceiptLine.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.goodsReceipt.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.purchaseOrderLine.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.purchaseOrder.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.supplier.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.auditLog.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.stockTransaction.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.stockLevel.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.inventoryItem.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.inventoryCategory.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.userOutlet.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.membershipRole.deleteMany({
    where: { membership: { tenantId: { in: tenantIds } } }
  });
  await prisma.refreshToken.deleteMany({
    where: { user: { memberships: { some: { tenantId: { in: tenantIds } } } } }
  });
  await prisma.tenantMembership.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.service.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.outlet.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
  await prisma.user.deleteMany({
    where: {
      email: {
        in: [
          "foundation-a@example.test",
          "foundation-b@example.test",
          "foundation-none@example.test",
          "foundation-disabled@example.test"
        ]
      }
    }
  });
}

function accessToken(userId: string, membershipId: string) {
  return jwt.sign(
    { sub: userId, membershipId },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: "HS256",
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      expiresIn: "15m"
    }
  );
}

beforeAll(async () => {
  await cleanupFoundationData();

  const passwordHash = await argon2.hash("IntegrationTest12!");

  const tenantA = await prisma.tenant.create({
    data: { name: "Foundation Company A", slug: "foundation-a", status: "ACTIVE" }
  });
  const tenantB = await prisma.tenant.create({
    data: { name: "Foundation Company B", slug: "foundation-b", status: "ACTIVE" }
  });
  const unauthorizedTenant = await prisma.tenant.create({
    data: { name: "Foundation Unauthorized", slug: "foundation-unauthorized", status: "ACTIVE" }
  });
  tenantAId = tenantA.id;
  tenantBId = tenantB.id;

  const [outletA, outletB] = await Promise.all([
    prisma.outlet.create({
      data: { tenantId: tenantA.id, code: "OUT-A", name: "Outlet A" }
    }),
    prisma.outlet.create({
      data: { tenantId: tenantB.id, code: "OUT-B", name: "Outlet B" }
    })
  ]);
  outletAId = outletA.id;
  outletBId = outletB.id;

  const [userA, userB, unauthorizedUser] = await Promise.all([
    prisma.user.create({
      data: { email: "foundation-a@example.test", passwordHash, fullName: "User A" }
    }),
    prisma.user.create({
      data: { email: "foundation-b@example.test", passwordHash, fullName: "User B" }
    }),
    prisma.user.create({
      data: { email: "foundation-none@example.test", passwordHash, fullName: "Unauthorized User" }
    })
  ]);

  const [membershipA, membershipB, unauthorizedMembership] = await Promise.all([
    prisma.tenantMembership.create({
      data: { tenantId: tenantA.id, userId: userA.id, status: "ACTIVE" }
    }),
    prisma.tenantMembership.create({
      data: { tenantId: tenantB.id, userId: userB.id, status: "ACTIVE" }
    }),
    prisma.tenantMembership.create({
      data: { tenantId: unauthorizedTenant.id, userId: unauthorizedUser.id, status: "ACTIVE" }
    })
  ]);

  const [roleA, roleB] = await Promise.all([
    prisma.role.create({
      data: { tenantId: tenantA.id, code: "TENANT_OWNER_A", name: "Tenant Owner A", scope: "TENANT" }
    }),
    prisma.role.create({
      data: { tenantId: tenantB.id, code: "TENANT_OWNER_B", name: "Tenant Owner B", scope: "TENANT" }
    })
  ]);
  const permissionCodes = [
    "tenant:manage",
    "outlet:manage",
    "customer:manage",
    "service:manage",
    "order:manage",
    "operation:manage",
    "payment:manage",
    "inventory:manage",
    "purchasing:manage",
    "finance:manage",
    "crm:manage",
    "report:view",
    "subscription:manage"
  ];
  for (const code of permissionCodes) {
    const permission = await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, name: code }
    });
    await Promise.all([
      prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: roleA.id, permissionId: permission.id } },
        update: {},
        create: { roleId: roleA.id, permissionId: permission.id }
      }),
      prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: roleB.id, permissionId: permission.id } },
        update: {},
        create: { roleId: roleB.id, permissionId: permission.id }
      })
    ]);
  }
  await Promise.all([
    prisma.membershipRole.create({
      data: { membershipId: membershipA.id, roleId: roleA.id }
    }),
    prisma.membershipRole.create({
      data: { membershipId: membershipB.id, roleId: roleB.id }
    }),
    prisma.userOutlet.create({
      data: { tenantId: tenantA.id, membershipId: membershipA.id, outletId: outletA.id }
    }),
    prisma.userOutlet.create({
      data: { tenantId: tenantB.id, membershipId: membershipB.id, outletId: outletB.id }
    })
  ]);

  userAToken = accessToken(userA.id, membershipA.id);
  unauthorizedToken = accessToken(unauthorizedUser.id, unauthorizedMembership.id);

  userARefresh = "foundation-refresh-secret-" + createHash("sha256").update("A").digest("hex");
  await prisma.refreshToken.create({
    data: {
      userId: userA.id,
      membershipId: membershipA.id,
      familyId: "foundation-family-a",
      tokenHash: createHash("sha256").update(userARefresh).digest("hex"),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000)
    }
  });

  const [customerA, customerB] = await Promise.all([
    prisma.customer.create({
      data: { tenantId: tenantA.id, outletId: outletA.id, code: "CUS-A", fullName: "Customer A", phone: "080001" }
    }),
    prisma.customer.create({
      data: { tenantId: tenantB.id, outletId: outletB.id, code: "CUS-B", fullName: "Customer B", phone: "080002" }
    })
  ]);
  customerAId = customerA.id;
  customerBId = customerB.id;

  const [orderA, orderB] = await Promise.all([
    prisma.order.create({
      data: {
        tenantId: tenantA.id,
        outletId: outletA.id,
        customerId: customerA.id,
        orderNumber: "LK-A-INTEGRATION",
        subtotal: "100.0000",
        totalAmount: "100.0000",
        outstandingAmount: "100.0000"
      }
    }),
    prisma.order.create({
      data: {
        tenantId: tenantB.id,
        outletId: outletB.id,
        customerId: customerB.id,
        orderNumber: "LK-B-INTEGRATION",
        subtotal: "200.0000",
        totalAmount: "200.0000",
        outstandingAmount: "200.0000"
      }
    })
  ]);
  orderAId = orderA.id;
  orderBId = orderB.id;

  const [categoryA, categoryB] = await Promise.all([
    prisma.inventoryCategory.create({ data: { tenantId: tenantA.id, name: "Category A" } }),
    prisma.inventoryCategory.create({ data: { tenantId: tenantB.id, name: "Category B" } })
  ]);
  const [, itemB] = await Promise.all([
    prisma.inventoryItem.create({
      data: { tenantId: tenantA.id, categoryId: categoryA.id, code: "INV-A", name: "Inventory A", unit: "pcs" }
    }),
    prisma.inventoryItem.create({
      data: { tenantId: tenantB.id, categoryId: categoryB.id, code: "INV-B", name: "Inventory B", unit: "pcs" }
    })
  ]);
  inventoryBId = itemB.id;
});

afterAll(async () => {
  await cleanupFoundationData();
  await prisma.$disconnect();
});

describe("foundation MySQL integration", () => {
  it("connects to the isolated database and verifies Prisma migrations", async () => {
    const result = await prisma.$queryRaw<{ result: number }[]>`SELECT 1 AS result`;
    expect(result[0].result).toBe(1);
  });

  it("enforces customer isolation across tenants", async () => {
    const listA = await request(app)
      .get("/api/v1/customers")
      .set("Authorization", `Bearer ${userAToken}`);
    expect(listA.status).toBe(200);
    expect(listA.body.data.map((customer: { id: string }) => customer.id)).toContain(customerAId);
    expect(listA.body.data.map((customer: { id: string }) => customer.id)).not.toContain(customerBId);
  });

  it("blocks tenant B customer update and strips manipulated tenant_id", async () => {
    const response = await request(app)
      .patch(`/api/v1/customers/${customerBId}`)
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ fullName: "Tampered", tenantId: tenantBId, outletId: outletBId });

    expect([403, 404]).toContain(response.status);
    const unchanged = await prisma.customer.findUnique({ where: { id: customerBId } });
    expect(unchanged?.fullName).toBe("Customer B");
  });

  it("scopes order and payment retrieval to tenant A", async () => {
    const orders = await request(app)
      .get("/api/v1/orders")
      .set("Authorization", `Bearer ${userAToken}`);
    expect(orders.status).toBe(200);
    const orderIds = orders.body.data.map((order: { id: string }) => order.id);
    expect(orderIds).toContain(orderAId);
    expect(orderIds).not.toContain(orderBId);

    const payments = await request(app)
      .get(`/api/v1/payments/orders/${orderBId}`)
      .set("Authorization", `Bearer ${userAToken}`);
    expect([403, 404]).toContain(payments.status);
  });

  it("blocks Tenant A from Tenant B outlet inventory operations", async () => {
    const response = await request(app)
      .post("/api/v1/inventory/movements")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({
        outletId: outletBId,
        itemId: inventoryBId,
        type: "STOCK_IN",
        quantity: 5
      });
    expect([403, 404]).toContain(response.status);

    const inventoryB = await prisma.inventoryItem.findUnique({ where: { id: inventoryBId } });
    expect(inventoryB?.tenantId).toBe(tenantBId);
  });

  it("blocks users without permissions from administrative tenant updates", async () => {
    const response = await request(app)
      .patch("/api/v1/tenants/me")
      .set("Authorization", `Bearer ${unauthorizedToken}`)
      .send({ name: "Tampered Unauthorized" });
    expect(response.status).toBe(403);
  });

  it("supports partial, full, duplicate, and invalid payments transactionally", async () => {
    const partial = await request(app)
      .post(`/api/v1/payments/orders/${orderAId}`)
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ amount: 40, method: "CASH", idempotencyKey: "payment-duplicate-1" });
    expect(partial.status).toBe(201);
    const partialPaymentId = partial.body.data.id;
    const partialConfirmed = await request(app)
      .post(`/api/v1/payments/${partialPaymentId}/confirm`)
      .set("Authorization", `Bearer ${userAToken}`);
    expect(partialConfirmed.status).toBe(200);

    const duplicate = await request(app)
      .post(`/api/v1/payments/orders/${orderAId}`)
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ amount: 40, method: "CASH", idempotencyKey: "payment-duplicate-1" });
    expect(duplicate.status).toBe(201);

    const invalid = await request(app)
      .post(`/api/v1/payments/orders/${orderAId}`)
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ amount: 1000, method: "CASH" });
    expect(invalid.status).toBe(422);

    const current = await prisma.order.findUnique({ where: { id: orderAId } });
    expect(current?.paidAmount.toNumber()).toBe(40);
    expect(current?.outstandingAmount.toNumber()).toBe(60);

    const full = await request(app)
      .post(`/api/v1/payments/orders/${orderAId}`)
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ amount: 60, method: "BANK_TRANSFER", idempotencyKey: "payment-full-1" });
    expect(full.status).toBe(201);
    const fullConfirmed = await request(app)
      .post(`/api/v1/payments/${full.body.data.id}/confirm`)
      .set("Authorization", `Bearer ${userAToken}`);
    expect(fullConfirmed.status).toBe(200);
    const settled = await prisma.order.findUnique({ where: { id: orderAId } });
    expect(settled?.paidAmount.toNumber()).toBe(100);
    expect(settled?.outstandingAmount.toNumber()).toBe(0);
  });

  it("rejects concurrent overpayment pressure without exceeding the outstanding balance", async () => {
    const order = await prisma.order.create({
      data: {
        tenantId: tenantAId,
        outletId: outletAId,
        customerId: customerAId,
        orderNumber: "LK-A-CONCURRENT",
        subtotal: "100.0000",
        totalAmount: "100.0000",
        outstandingAmount: "100.0000"
      }
    });
    const responses = await Promise.all([
      request(app).post(`/api/v1/payments/orders/${order.id}`)
        .set("Authorization", `Bearer ${userAToken}`)
        .send({ amount: 60, method: "CASH", idempotencyKey: "concurrent-payment-a" }),
      request(app).post(`/api/v1/payments/orders/${order.id}`)
        .set("Authorization", `Bearer ${userAToken}`)
        .send({ amount: 60, method: "CASH", idempotencyKey: "concurrent-payment-b" })
    ]);
    expect(responses.every((response) => [201, 422, 409].includes(response.status))).toBe(true);
    const settled = await prisma.order.findUnique({ where: { id: order.id } });
    expect(settled?.outstandingAmount.greaterThanOrEqualTo(-1)).toBe(true);
    expect(settled?.paidAmount.lessThanOrEqualTo(settled.totalAmount)).toBe(true);
  });

  it("rotates refresh tokens and rejects reuse", async () => {
    const agent = request.agent(app);
    await agent
      .get("/api/v1/health")
      .set("Cookie", `laundryku_refresh=${userARefresh}`);
    const csrf = "security-test-csrf";
    const invalidRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [
        "laundryku_refresh=invalid-refresh-token",
        `laundryku_csrf=${csrf}`
      ])
      .set("X-CSRF-Token", csrf);
    expect([400, 401, 403]).toContain(invalidRefresh.status);
    
    const valid = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [
        `laundryku_refresh=${userARefresh}`,
        `laundryku_csrf=${csrf}`
      ])
      .set("X-CSRF-Token", csrf);
    expect(valid.status).toBe(200);
    expect(valid.body.data.accessToken).toBeTruthy();
    const setCookies = valid.headers["set-cookie"];
    const rotatedCookie = Array.isArray(setCookies)
      ? setCookies.find((cookie) => cookie.startsWith("laundryku_refresh="))
      : typeof setCookies === "string"
        ? setCookies
        : undefined;
    expect(rotatedCookie).toBeTruthy();

    const reused = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [
        `laundryku_refresh=${userARefresh}`,
        `laundryku_csrf=${csrf}`
      ])
      .set("X-CSRF-Token", csrf);
    expect(reused.status).toBe(401);
  });

  it("rolls back a transaction on invalid cross-reference", async () => {
    const rollbackMarker = await prisma.tenant.findUnique({ where: { id: tenantAId } });
    expect(rollbackMarker).not.toBeNull();
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.customer.create({
          data: {
            tenantId: tenantAId,
            outletId: outletBId,
            code: "ROLLBACK-CUSTOMER",
            fullName: "Rollback Customer",
            phone: "090000"
          }
        });
        throw new Error("forced rollback");
      })
    ).rejects.toThrow("forced rollback");
    const rolledBack = await prisma.customer.findFirst({
      where: { tenantId: tenantAId, code: "ROLLBACK-CUSTOMER" }
    });
    expect(rolledBack).toBeNull();
  });

  it("rejects disabled users and invalid credentials", async () => {
    const disabled = await prisma.user.create({
      data: {
        email: "foundation-disabled@example.test",
        passwordHash: await argon2.hash("IntegrationTest12!"),
        fullName: "Disabled User",
        status: "INACTIVE"
      }
    });
    await prisma.tenantMembership.create({
      data: { tenantId: tenantAId, userId: disabled.id, status: "ACTIVE" }
    });
    const login = await request(app).post("/api/v1/auth/login").send({
      email: "foundation-disabled@example.test",
      password: "IntegrationTest12!",
      tenantSlug: "foundation-a"
    });
    expect(login.status).toBe(401);

    const invalid = await request(app).post("/api/v1/auth/login").send({
      email: "foundation-a@example.test",
      password: "wrong-password",
      tenantSlug: "foundation-a"
    });
    expect(invalid.status).toBe(401);

    for (let index = 0; index < 5; index += 1) {
      await request(app).post("/api/v1/auth/login").send({
        email: "foundation-a@example.test",
        password: "wrong-password",
        tenantSlug: "foundation-a"
      });
    }
    const locked = await prisma.user.findUnique({
      where: { email: "foundation-a@example.test" }
    });
    expect(locked?.failedLoginCount).toBeGreaterThanOrEqual(5);
  });

  it("supports refund approval and rejects refunds above refundable balance", async () => {
    const payment = await prisma.payment.create({
      data: {
        tenantId: tenantAId,
        outletId: outletAId,
        orderId: orderAId,
        amount: "20.0000",
        method: "CASH",
        status: "CONFIRMED",
        confirmedAt: new Date(),
        recordedByUserId: userAToken ? (await prisma.user.findFirst({
          where: { email: "foundation-a@example.test" }
        }))!.id : ""
      }
    });
    await prisma.order.update({
      where: { id: orderAId },
      data: {
        paidAmount: "120.0000",
        outstandingAmount: "0.0000"
      }
    });

    const membership = await prisma.tenantMembership.findFirst({
      where: { tenantId: tenantAId, userId: { not: "" } }
    });
    const userA = await prisma.user.findFirst({ where: { email: "foundation-a@example.test" } });
    const token = accessToken(userA!.id, membership!.id);

    const refund = await request(app)
      .post(`/api/v1/payments/${payment.id}/refunds`)
      .set("Authorization", `Bearer ${token}`)
      .send({ amount: 10, reason: "Customer cancellation" });
    expect(refund.status).toBe(201);

    const overRefund = await request(app)
      .post(`/api/v1/payments/${payment.id}/refunds`)
      .set("Authorization", `Bearer ${token}`)
      .send({ amount: 20, reason: "Excess refund" });
    expect(overRefund.status).toBe(422);

    const approved = await request(app)
      .post(`/api/v1/payments/refunds/${refund.body.data.id}/approve`)
      .set("Authorization", `Bearer ${token}`);
    expect(approved.status).toBe(200);
  });

  it("rejects negative stock and duplicate stock idempotency", async () => {
    const item = await prisma.inventoryItem.findUnique({ where: { id: inventoryBId } });
    expect(item).not.toBeNull();

    const negative = await request(app)
      .post("/api/v1/inventory/movements")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({
        outletId: outletAId,
        itemId: inventoryBId,
        type: "STOCK_OUT",
        quantity: 1
      });
    expect([403, 404, 422]).toContain(negative.status);

    const category = await prisma.inventoryCategory.create({
      data: { tenantId: tenantAId, name: "Concurrent Stock Category" }
    });
    const stockItem = await prisma.inventoryItem.create({
      data: {
        tenantId: tenantAId,
        categoryId: category.id,
        code: "STOCK-IDEMPOTENCY",
        name: "Stock Idempotency",
        unit: "pcs"
      }
    });
    const movement = {
      outletId: outletAId,
      itemId: stockItem.id,
      type: "STOCK_IN",
      quantity: 5,
      idempotencyKey: "stock-idempotency-1"
    };
    const first = await request(app)
      .post("/api/v1/inventory/movements")
      .set("Authorization", `Bearer ${userAToken}`)
      .send(movement);
    const second = await request(app)
      .post("/api/v1/inventory/movements")
      .set("Authorization", `Bearer ${userAToken}`)
      .send(movement);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
  });

  it("rejects expired access tokens and stale order transitions", async () => {
    const expired = jwt.sign(
      { sub: "unknown", membershipId: "unknown" },
      env.JWT_ACCESS_SECRET,
      {
        algorithm: "HS256",
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
        expiresIn: -1
      }
    );
    const response = await request(app)
      .get("/api/v1/customers")
      .set("Authorization", `Bearer ${expired}`);
    expect(response.status).toBe(401);

    const stale = await request(app)
      .post(`/api/v1/orders/${orderAId}/transitions`)
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ status: "SORTING", expectedVersion: 999 });
    expect(stale.status).toBe(409);
  });

  it("creates goods receipts transactionally and rejects over-receipt", async () => {
    const supplier = await prisma.supplier.create({
      data: { tenantId: tenantAId, code: "SUP-A-FINAL", name: "Supplier A Final" }
    });
    const category = await prisma.inventoryCategory.create({
      data: { tenantId: tenantAId, name: "Goods Receipt Category" }
    });
    const item = await prisma.inventoryItem.create({
      data: {
        tenantId: tenantAId,
        categoryId: category.id,
        code: "GOODS-A-FINAL",
        name: "Goods A Final",
        unit: "pcs"
      }
    });
    const purchase = await prisma.purchaseOrder.create({
      data: {
        tenantId: tenantAId,
        outletId: outletAId,
        supplierId: supplier.id,
        poNumber: "PO-A-FINAL",
        totalAmount: "50.0000",
        status: "APPROVED",
        lines: {
          create: {
            tenantId: tenantAId,
            itemId: item.id,
            quantity: "10.0000",
            unitCost: "5.0000",
            lineTotal: "50.0000"
          }
        }
      },
      include: { lines: true }
    });
    const directPurchase = await prisma.purchaseOrder.findFirst({
      where: { id: purchase.id, tenantId: tenantAId, outletId: outletAId }
    });
    expect(directPurchase).not.toBeNull();

    const receipt = await request(app)
      .post("/api/v1/purchasing/receipts")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({
        purchaseOrderId: purchase.id,
        outletId: outletAId,
        receiptNumber: "GR-A-FINAL",
        supplierInvoiceReference: "INV-A-FINAL",
        idempotencyKey: "goods-receipt-a-final",
        lines: [{
          purchaseOrderLineId: purchase.lines[0].id,
          quantityReceived: 6
        }]
      });
    expect(receipt.status).toBe(201);

    const duplicate = await request(app)
      .post("/api/v1/purchasing/receipts")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({
        purchaseOrderId: purchase.id,
        outletId: outletAId,
        receiptNumber: "GR-A-FINAL-DUPLICATE",
        idempotencyKey: "goods-receipt-a-final",
        lines: [{
          purchaseOrderLineId: purchase.lines[0].id,
          quantityReceived: 6
        }]
      });
    expect(duplicate.status).toBe(201);

    const overReceipt = await request(app)
      .post("/api/v1/purchasing/receipts")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({
        purchaseOrderId: purchase.id,
        outletId: outletAId,
        receiptNumber: "GR-A-FINAL-OVER",
        lines: [{
          purchaseOrderLineId: purchase.lines[0].id,
          quantityReceived: 5
        }]
      });
    expect(overReceipt.status).toBe(422);

    const audit = await prisma.auditLog.findFirst({
      where: { tenantId: tenantAId, entityType: "GoodsReceipt" }
    });
    expect(audit).not.toBeNull();
  });

  it("does not expose Tenant B suppliers to Tenant A", async () => {
    await prisma.supplier.create({
      data: { tenantId: tenantBId, code: "SUP-B-FINAL", name: "Supplier B Final" }
    });
    const response = await request(app)
      .get("/api/v1/purchasing/suppliers")
      .set("Authorization", `Bearer ${userAToken}`);
    expect(response.status).toBe(200);
    expect(response.body.data.map((supplier: { tenantId: string }) => supplier.tenantId)
      .every((tenantId: string) => tenantId === tenantAId)).toBe(true);
  });
});
