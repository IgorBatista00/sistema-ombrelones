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

describe("IPI por produto (por fora)", () => {
  it("soma ao valor de venda e não mexe no lucro", async () => {
    const { withIpi } = await import("@/modules/pricing/simulator-math");
    expect(withIpi(100000, 5)).toEqual({ ipiCents: 5000, totalCents: 105000 });
    expect(withIpi(100000, 0)).toEqual({ ipiCents: 0, totalCents: 100000 });
    expect(margin(100000, 50000, F)!.profitCents).toBe(30000);
  });
  it("conjunto usa a média ponderada pelo valor dos itens", async () => {
    const { kitIpiPct } = await import("@/modules/pricing/simulator-math");
    expect(kitIpiPct([{ weightCents: 300000, ipiPct: 10 }, { weightCents: 100000, ipiPct: 0 }])).toBe(7.5);
    expect(kitIpiPct([{ weightCents: null, ipiPct: 4 }, { weightCents: null, ipiPct: 6 }])).toBe(5);
  });
});

describe("IPI do conjunto item a item", () => {
  it("divide o preço pelo valor dos itens e aplica o IPI de cada um", async () => {
    const { kitIpi } = await import("@/modules/pricing/simulator-math");
    // conjunto R$ 1.000: ombrelone vale 3/4 (IPI 6,5%), base 1/4 (IPI 0%)
    const r = kitIpi(100000, [{ weightCents: 90000, ipiPct: 6.5 }, { weightCents: 30000, ipiPct: 0 }]);
    expect(r.allocs).toEqual([75000, 25000]); expect(r.ipi).toEqual([4875, 0]);
    expect(r.ipiCents).toBe(4875); expect(r.totalCents).toBe(104875);
  });
});
