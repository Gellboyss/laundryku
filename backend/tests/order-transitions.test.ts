import { describe, expect, it } from "vitest";
import { allowedTransitions } from "../src/modules/orders/routes.js";

describe("order status transitions", () => {
  it("allows the normal operational sequence", () => {
    expect(allowedTransitions.ORDER_RECEIVED).toContain("SORTING");
    expect(allowedTransitions.SORTING).toContain("WASHING");
    expect(allowedTransitions.WASHING).toContain("DRYING");
    expect(allowedTransitions.DRYING).toContain("IRONING");
    expect(allowedTransitions.IRONING).toContain("QUALITY_CONTROL");
    expect(allowedTransitions.QUALITY_CONTROL).toContain("PACKAGING");
    expect(allowedTransitions.PACKAGING).toContain("READY_FOR_PICKUP");
    expect(allowedTransitions.READY_FOR_PICKUP).toContain("COMPLETED");
  });

  it("rejects transitions outside the state machine", () => {
    expect(allowedTransitions.COMPLETED).not.toContain("SORTING");
    expect(allowedTransitions.CANCELLED).not.toContain("READY_FOR_PICKUP");
  });
});
