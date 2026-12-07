import type { Request } from "express";
import type { AuthContext } from "../auth/types.js";
import { prisma } from "../prisma/client.js";
import { AppError } from "../http/errors.js";

export function tenantContext(request: Request): AuthContext {
  if (!request.authContext) {
    throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
  }
  return request.authContext;
}

export function assertOutlet(context: AuthContext, outletId: string) {
  if (context.outletIds.length > 0 && !context.outletIds.includes(outletId)) {
    throw new AppError("FORBIDDEN", "The outlet is outside your assigned scope.", 403);
  }
}

export async function assertTenantOutlet(tenantId: string, outletId: string) {
  const outlet = await prisma.outlet.findFirst({
    where: { id: outletId, tenantId, deletedAt: null }
  });
  if (!outlet) {
    throw new AppError("OUTLET_NOT_FOUND", "Outlet was not found.", 404);
  }
  return outlet;
}
