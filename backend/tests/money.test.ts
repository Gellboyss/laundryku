import { describe, expect, it } from "vitest";
import { Decimal } from "@prisma/client/runtime/library";

describe("decimal money calculations", () => {
  it("does not lose cents across payment arithmetic", () => {
    const total = new Decimal("125000.5000");
    const payment = new Decimal("25000.2500");
    const balance = total.minus(payment);

    expect(balance.toFixed(4)).toBe("100000.2500");
  });

  it("keeps stock balances decimal-safe", () => {
    const current = new Decimal("10.5000");
    const incoming = new Decimal("2.2500");

    expect(current.plus(incoming).toFixed(4)).toBe("12.7500");
  });
});
