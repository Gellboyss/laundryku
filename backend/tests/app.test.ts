import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("API foundation", () => {
  const app = createApp();

  it("returns a successful health response", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe("ok");
  });

  it("returns a stable not-found response", async () => {
    const response = await request(app).get("/api/v1/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "The requested resource was not found."
      }
    });
  });

  it("registers payment confirmation independently of payment initiation", async () => {
    const response = await request(app)
      .post("/api/v1/payments/payment-placeholder/confirm")
      .set("Authorization", "Bearer invalid-token");

    expect(response.status).toBe(401);
  });
});
