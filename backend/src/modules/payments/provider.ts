export interface PaymentProvider {
  initiate(input: {
    amount: string;
    reference?: string;
  }): Promise<{ providerReference: string; status: "PENDING" }>;
  confirm(input: { providerReference: string }): Promise<{ status: "CONFIRMED" }>;
}

export class ManualPaymentProvider implements PaymentProvider {
  async initiate(input: { amount: string; reference?: string }) {
    return {
      providerReference: input.reference ?? `MANUAL-${Date.now()}`,
      status: "PENDING" as const
    };
  }

  async confirm(input: { providerReference: string }) {
    void input;
    return { status: "CONFIRMED" as const };
  }
}
