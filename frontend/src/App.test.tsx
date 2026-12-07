import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAccessToken } from "./api";
import { App } from "./App";

const user = { id: "user-1", email: "owner@example.test", fullName: "Ayu Laundry" };
const tenant = { id: "tenant-1", name: "Laundry Sejahtera", slug: "laundry-sejahtera" };
const permissions = ["customer:manage", "service:manage", "order:manage", "payment:manage", "report:view"];
const outlet = { id: "outlet-1", name: "Outlet Utama", code: "UTAMA" };
const customer = {
  id: "customer-1",
  code: "CUS-001",
  fullName: "Budi Santoso",
  phone: "08123456789",
  email: "budi@example.test",
  notes: null,
  outletId: "outlet-1",
  createdAt: "2026-12-07T08:00:00.000Z"
};
const service = {
  id: "service-1",
  code: "CUCI-KERING",
  name: "Cuci kering",
  pricingMode: "WEIGHT" as const,
  unitPrice: "10000",
  minimumWeight: "1",
  estimatedMinutes: 60,
  isAvailable: true
};

function response(data: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data
  } as Response;
}

function success(data: unknown) {
  return { success: true, data };
}

let customerRows: typeof customer[];
let orderRows: Array<Record<string, unknown>>;
let paymentRows: Array<Record<string, unknown>>;
let fetchMock: ReturnType<typeof vi.fn>;

function installApiMock() {
  customerRows = [];
  orderRows = [];
  paymentRows = [];
  fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (path === "/api/v1/auth/refresh") return response({ success: false }, 401);
    if (path === "/api/v1/auth/login") {
      return response(success({ accessToken: "test-access-token", tenant, user }));
    }
    if (path === "/api/v1/auth/me") {
      if (!new Headers(init?.headers).has("Authorization")) {
        return response({ success: false, error: { message: "Unauthorized" } }, 401);
      }
      return response(success({ user, tenant, permissions, outletIds: [] }));
    }
    if (path === "/api/v1/outlets") return response(success([outlet]));
    if (path === "/api/v1/reports/summary") {
      return response(success({
        totalOrders: 0,
        averageOrderValue: "0",
        confirmedPayments: "0",
        outstandingPayments: "0",
        revenue: "0"
      }));
    }
    if (path.startsWith("/api/v1/orders") && method === "GET") return response(success(orderRows));
    if (path === "/api/v1/orders" && method === "POST") {
      const body = JSON.parse(String(init?.body)) as {
        customerId: string;
        discountAmount: number;
        lines: Array<{ serviceId: string; weight: number; quantity: number }>;
      };
      const orderCustomer = customerRows.find((item) => item.id === body.customerId) ?? customer;
      const subtotal = body.lines.reduce((sum, line) => sum + line.weight * Number(service.unitPrice), 0);
      const created = {
        id: "order-1",
        orderNumber: "LK-TEST-0001",
        status: "ORDER_RECEIVED",
        subtotal: String(subtotal),
        discountAmount: String(body.discountAmount),
        additionalChargeAmount: "0",
        taxAmount: "0",
        totalAmount: String(subtotal - body.discountAmount),
        paidAmount: "0",
        outstandingAmount: String(subtotal - body.discountAmount),
        receivedAt: "2026-12-07T08:00:00.000Z",
        customer: orderCustomer,
        outlet,
        lines: body.lines.map((line) => ({
          serviceNameSnapshot: service.name,
          pricingModeSnapshot: service.pricingMode,
          quantity: line.quantity,
          weight: line.weight,
          unitPriceSnapshot: service.unitPrice,
          lineTotal: String(line.weight * Number(service.unitPrice))
        })),
        version: 0
      };
      orderRows = [created];
      return response(success(created), 201);
    }
    if (path === "/api/v1/services" && method === "GET") return response(success([service]));
    if (path.startsWith("/api/v1/payments/orders/") && method === "GET") {
      return response(success(paymentRows));
    }
    if (path.startsWith("/api/v1/payments/orders/") && method === "POST") {
      const body = JSON.parse(String(init?.body)) as { amount: number; method: string };
      const payment = {
        id: "payment-1",
        amount: String(body.amount),
        method: body.method,
        status: "PENDING",
        reference: "MANUAL-1",
        createdAt: "2026-12-07T08:01:00.000Z"
      };
      paymentRows = [payment];
      return response(success(payment), 201);
    }
    if (path === "/api/v1/payments/payment-1/confirm" && method === "POST") {
      paymentRows = paymentRows.map((payment) => ({ ...payment, status: "CONFIRMED" }));
      return response(success(paymentRows[0]));
    }
    if (path.startsWith("/api/v1/customers") && method === "GET") {
      const query = path.split("?")[1] ?? "";
      const term = new URLSearchParams(query).get("search")?.toLowerCase();
      return response(success(customerRows.filter((item) =>
        !term || `${item.fullName} ${item.phone}`.toLowerCase().includes(term)
      )));
    }
    if (path === "/api/v1/customers" && method === "POST") {
      const body = JSON.parse(String(init?.body)) as { fullName: string; phone: string; email?: string };
      customerRows = [{
        ...customer,
        id: "customer-created",
        code: "CUS-NEW",
        fullName: body.fullName,
        phone: body.phone,
        email: body.email ?? ""
      }];
      return response(success(customerRows[0]), 201);
    }
    return response({ success: false, error: { message: `Unhandled mock route ${method} ${path}` } }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
}

async function signIn() {
  render(<App />);
  await screen.findByRole("heading", { name: "Selamat datang kembali" });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: user.email } });
  fireEvent.change(screen.getByLabelText("Kata sandi"), { target: { value: "SecurePassword123!" } });
  fireEvent.click(screen.getByRole("button", { name: "Masuk ke aplikasi" }));
  await screen.findByRole("heading", { name: "Ringkasan operasional" });
}

describe("Laundryku ERP frontend", () => {
  beforeEach(() => {
    setAccessToken(null);
    installApiMock();
  });

  afterEach(() => {
    cleanup();
    setAccessToken(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders the sign-in screen for an anonymous user", async () => {
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Selamat datang kembali" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Masuk" })).toHaveAttribute("aria-selected", "true");
  });

  it("switches to company registration", async () => {
    render(<App />);

    fireEvent.click(await screen.findByRole("tab", { name: "Daftarkan perusahaan" }));

    expect(screen.getByLabelText("Nama perusahaan")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buat perusahaan" })).toBeInTheDocument();
  });

  it("authenticates, renders live dashboard values, and navigates to customer management", async () => {
    await signIn();

    expect(await screen.findByText("Outlet Utama")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/reports/summary",
      expect.objectContaining({ credentials: "include" })
    );

    fireEvent.click(screen.getByRole("link", { name: /Pelanggan/ }));
    expect(await screen.findByRole("heading", { name: "Pelanggan" })).toBeInTheDocument();
    expect(screen.getByText("Belum ada pelanggan")).toBeInTheDocument();
  });

  it("creates a customer through the backend API and displays the saved result", async () => {
    await signIn();
    fireEvent.click(screen.getByRole("link", { name: /Pelanggan/ }));
    await screen.findByRole("heading", { name: "Pelanggan" });
    fireEvent.click(screen.getByRole("button", { name: "＋ Pelanggan baru" }));

    fireEvent.change(screen.getByLabelText("Nama lengkap"), { target: { value: "Budi Santoso" } });
    fireEvent.change(screen.getByLabelText("Nomor telepon"), { target: { value: "08123456789" } });
    fireEvent.change(screen.getByLabelText("Email (opsional)"), { target: { value: "budi@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan pelanggan" }));

    expect(await screen.findByText("Budi Santoso")).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/v1/customers",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  it("creates an order from real catalog data and requires explicit payment confirmation", async () => {
    customerRows = [customer];
    await signIn();
    fireEvent.click(screen.getByRole("link", { name: /Pesanan/ }));
    await screen.findByRole("heading", { name: "Pesanan" });
    fireEvent.click(screen.getAllByRole("button", { name: "＋ Buat pesanan" })[0]);

    fireEvent.change(screen.getByLabelText("Pelanggan"), { target: { value: customer.id } });
    fireEvent.change(screen.getByLabelText("Layanan"), { target: { value: service.id } });
    fireEvent.change(screen.getByLabelText("Berat (kg)"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: /^Buat pesanan$/ }));

    await waitFor(() => {
      expect(screen.getAllByRole("heading", { name: "LK-TEST-0001" }).length).toBeGreaterThan(0);
    });
    expect(screen.getByText("Cuci kering")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/orders",
      expect.objectContaining({ method: "POST" })
    );

    fireEvent.click(screen.getByRole("button", { name: "Catat pembayaran" }));
    expect(await screen.findByRole("button", { name: "Konfirmasi" })).toBeInTheDocument();
    expect(screen.getByText("PENDING")).toBeInTheDocument();

    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Konfirmasi" }));
    expect(await screen.findByText("CONFIRMED")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/payments/payment-1/confirm",
      expect.objectContaining({ method: "POST" })
    );
  });
});
