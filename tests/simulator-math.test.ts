import { describe, expect, it } from "vitest";
import { margin, priceForMargin } from "@/modules/pricing/simulator-math";

const F = { taxPct: 10, others: [{ name: "Cartão", pct: 4 }, { name: "Comissão", pct: 6 }] };
describe("simulador Lojista Tabela", () => {
  it("lucro e margem sobre o preço de venda", () => {
    const m = margin(100000, 50000, F)!; // venda 1.000, custo 500, 20% de imposto+taxas
    expect(m.taxCents).toBe(10000); expect(m.otherCents).toBe(10000); expect(m.profitCents).toBe(30000); expect(m.marginPct).toBe(30); expect(m.markupX).toBe(2);
  });
  it("preço para a margem desejada fecha a conta", () => {
    const p = priceForMargin(50000, F, 30)!;
    expect(p).toBe(100000);
    expect(margin(p, 50000, F)!.marginPct).toBeCloseTo(30, 5);
  });
  it("sem custo ou sem preço não calcula; soma acima de 100% não tem preço", () => {
    expect(margin(null, 100, F)).toBeNull(); expect(margin(100, null, F)).toBeNull();
    expect(priceForMargin(100, F, 85)).toBeNull();
  });
});
