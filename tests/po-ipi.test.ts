import { describe, expect, it } from "vitest";
import { parseIpi, poTotals } from "@/modules/purchase-orders/rules";

describe("ordem de compra: IPI e totais", () => {
  it("lê a alíquota de IPI", () => {
    expect(parseIpi("")).toBeNull();
    expect(parseIpi("5")).toBe(5);
    expect(parseIpi("6,5%")).toBe(6.5);
    expect(parseIpi("150")).toBe(-1);
    expect(parseIpi("abc")).toBe(-1);
  });
  it("soma mercadoria, IPI e total; item sem valor fica de fora", () => {
    const t = poTotals([
      { unitCostCents: 10000, quantity: 3, ipiPct: 10 },   // 300,00 + 30,00
      { unitCostCents: 2550, quantity: 2, ipiPct: null },  // 51,00
      { unitCostCents: null, quantity: 5, ipiPct: 5 },
    ]);
    expect(t.goodsCents).toBe(35100);
    expect(t.ipiCents).toBe(3000);
    expect(t.totalCents).toBe(38100);
    expect(t.partial).toBe(true);
    expect(t.lines[0]).toEqual({ goodsCents: 30000, ipiCents: 3000, totalCents: 33000 });
  });
  it("sem nenhum valor, totais ficam vazios", () => {
    expect(poTotals([{ unitCostCents: null, quantity: 1, ipiPct: null }]).totalCents).toBeNull();
  });
});
