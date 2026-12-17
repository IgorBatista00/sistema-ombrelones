import { describe, expect, it } from "vitest";
import { paymentDisplay } from "@/modules/pricing/payment-display";

const base = { methods: ["PIX", "BOLETO", "CREDIT_CARD"] as ("PIX" | "BOLETO" | "CREDIT_CARD")[], pixDiscountPct: 5, maxInstallments: 10, interestFree: true, minInstallmentCents: 5000, boletoDueDays: 3 };

describe("condições de pagamento na loja", () => {
  it("calcula Pix com desconto, parcelas e boleto", () => {
    const d = paymentDisplay(308990, base);
    expect(d.pix).toEqual({ cents: 293541, pct: 5 });
    expect(d.card).toEqual({ n: 10, perCents: 30899, interestFree: true });
    expect(d.boleto).toEqual({ dueDays: 3 });
  });
  it("respeita a parcela mínima", () => {
    expect(paymentDisplay(27077, base).card).toEqual({ n: 5, perCents: 5416, interestFree: true }); // R$ 270,77 → até 5x de R$ 54,16
    expect(paymentDisplay(3000, base).card?.n).toBe(1);
  });
  it("não mostra o que está desligado", () => {
    const d = paymentDisplay(10000, { ...base, methods: ["BOLETO"], pixDiscountPct: 0 });
    expect(d.pix).toBeNull(); expect(d.card).toBeNull(); expect(d.boleto).not.toBeNull();
    expect(paymentDisplay(10000, null)).toEqual({ pix: null, card: null, boleto: null });
  });
  it("Pix sem desconto mostra o mesmo preço; desconto limitado a 30%", () => {
    expect(paymentDisplay(10000, { ...base, pixDiscountPct: 0 }).pix).toEqual({ cents: 10000, pct: 0 });
    expect(paymentDisplay(10000, { ...base, pixDiscountPct: 80 }).pix?.pct).toBe(30);
  });
});
