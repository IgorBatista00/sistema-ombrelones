import { describe, expect, it } from "vitest";
import { newAverageCost, reverseAverageCost } from "@/modules/inventory/movements-rules";

describe("alterar compra: estorno do custo médio", () => {
  it("desfaz exatamente uma entrada", () => {
    const after = newAverageCost(10, 1000, 5, 1600); // 10 un. a 10,00 + 5 un. a 16,00 → 12,00
    expect(after).toBe(1200);
    expect(reverseAverageCost(15, after, 5, 1600, 1000)).toEqual({ stock: 10, avgCents: 1000 });
  });
  it("sem saldo restante volta ao médio de antes da nota", () => {
    expect(reverseAverageCost(5, 1600, 5, 1600, null)).toEqual({ stock: 0, avgCents: null });
    expect(reverseAverageCost(3, 1600, 5, 1600, 900)).toEqual({ stock: -2, avgCents: 900 });
    expect(reverseAverageCost(30, 10150, 10, 10150, null)).toEqual({ stock: 20, avgCents: null }); // médio veio só desta nota
  });
});
