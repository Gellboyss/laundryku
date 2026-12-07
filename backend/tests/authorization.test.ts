import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { requirePermission } from "../src/shared/auth/middleware.js";

describe("permission middleware", () => {
  it("allows a request with the required permission", () => {
    const next = vi.fn();
    const request = {
      authContext: {
        userId: "user-1",
        tenantId: "tenant-1",
        membershipId: "membership-1",
        outletIds: ["outlet-1"],
        permissions: ["order:manage"]
      }
    } as unknown as Request;

    requirePermission("order:manage")(request, {} as Response, next);

    expect(next).toHaveBeenCalledWith();
  });

  it("returns FORBIDDEN for a missing permission", () => {
    const next = vi.fn();
    const request = {
      authContext: {
        userId: "user-1",
        tenantId: "tenant-1",
        membershipId: "membership-1",
        outletIds: [],
        permissions: ["customer:manage"]
      }
    } as unknown as Request;

    requirePermission("order:manage")(request, {} as Response, next);

    const error = next.mock.calls[0][0];
    expect(error.code).toBe("FORBIDDEN");
  });
});
