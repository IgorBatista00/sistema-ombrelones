import { describe, expect, it } from "vitest";
import { abc, abcSummary, clientKey, itemNet, median, periodRange, placeOf } from "@/modules/quotes/analytics-rules";

describe("curva ABC", () => {
  it("classifica pelo acumulado antes do item", () => {
    const r = abc([{ v: 10 }, { v: 50 }, { v: 25 }, { v: 10 }, { v: 5 }], (x) => x.v);
    expect(r.map((x) => [x.row.v, x.cls])).toEqual([[50, "A"], [25, "A"], [10, "A"], [10, "B"], [5, "C"]]);
    expect(r.at(-1)!.cumulative).toBeCloseTo(1);
    const s = abcSummary(r);
    expect(s.A.count).toBe(3); expect(s.A.share).toBeCloseTo(0.85);
  });
  it("lista vazia e valores zerados", () => {
    expect(abc([], (x: number) => x)).toEqual([]);
    expect(abc([0, 0], (x) => x).map((x) => x.cls)).toEqual(["A", "A"]);
  });
});

describe("cidade e UF", () => {
  it("lê os formatos do orçamento", () => {
    expect(placeOf(null, "cláudio/mg")).toEqual({ city: "Cláudio", uf: "MG" });
    expect(placeOf(null, "Belo Horizonte - MG")).toEqual({ city: "Belo Horizonte", uf: "MG" });
    expect(placeOf(null, "São José dos Campos, SP")).toEqual({ city: "São José dos Campos", uf: "SP" });
    expect(placeOf(null, "Divinópolis MG")).toEqual({ city: "Divinópolis", uf: "MG" });
    expect(placeOf(null, "Itaúna")).toEqual({ city: "Itaúna", uf: null });
    expect(placeOf(null, "")).toEqual({ city: null, uf: null });
  });
  it("prefere o cadastro do cliente", () => {
    expect(placeOf({ city: "RIO DE JANEIRO", state: "rj" }, "Outra/SP")).toEqual({ city: "Rio de Janeiro", uf: "RJ" });
  });
});

describe("apoio", () => {
  it("rateia o desconto geral entre os itens", () => {
    expect(itemNet([{ totalCents: 7500 }, { totalCents: 2500 }], 1000)).toEqual([6750, 2250]);
    expect(itemNet([{ totalCents: 100 }], 0)).toEqual([100]);
  });
  it("chave do cliente", () => {
    expect(clientKey({ clientId: "x", doc: null, name: "A" })).toBe("c:x");
    expect(clientKey({ clientId: null, doc: "12.345.678/0001-90", name: "A" })).toBe("d:12345678000190");
    expect(clientKey({ clientId: null, doc: "", name: " loja  a " })).toBe("n:LOJA A");
  });
  it("mediana e períodos", () => {
    expect(median([5, 1, 3])).toBe(3); expect(median([1, 2, 3, 10])).toBe(3); expect(median([])).toBeNull();
    const p = periodRange("mes", new Date("2026-12-22T15:00:00Z"));
    expect(p.from!.toISOString()).toBe("2026-12-01T03:00:00.000Z"); expect(p.to!.toISOString()).toBe("2026-12-23T03:00:00.000Z");
    expect(periodRange("mes-passado", new Date("2026-01-10T15:00:00Z")).from!.toISOString()).toBe("2025-12-01T03:00:00.000Z");
  });
});
