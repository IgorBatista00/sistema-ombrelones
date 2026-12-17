import { describe, expect, it } from "vitest";
import { natureOf, natureSummary } from "@/modules/finance/expense-rules";

describe("saídas fixas x variáveis", () => {
  it("usa o tipo da saída, senão o da categoria, senão variável", () => {
    expect(natureOf({ nature: "VARIAVEL", category: "Aluguel" }, {})).toBe("VARIAVEL");
    expect(natureOf({ nature: null, category: "Aluguel" }, {})).toBe("FIXA");
    expect(natureOf({ category: "Contador" }, { Contador: "FIXA" })).toBe("FIXA");
    expect(natureOf({ category: "Nova" }, {})).toBe("VARIAVEL");
  });
  it("soma em aberto e pago por tipo", () => {
    const s = natureSummary([{ status: "PAGA", amountCents: 100, paidCents: 110, nature: "FIXA" }, { status: "A_PAGAR", amountCents: 50, paidCents: null, nature: "FIXA" }, { status: "PAGA", amountCents: 30, paidCents: null, nature: "VARIAVEL" }]);
    expect(s.FIXA).toEqual({ open: 50, paid: 110, count: 2 }); expect(s.VARIAVEL).toEqual({ open: 0, paid: 30, count: 1 });
  });
});
