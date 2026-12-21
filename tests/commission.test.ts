import { describe, expect, it } from "vitest";
import { commissionOf, fmtCommission, parseCommission, saleBelongsTo } from "@/modules/admin-users/commission";

describe("comissão por usuário", () => {
  it("lê o percentual", () => {
    expect(parseCommission("3")).toBe(300);
    expect(parseCommission("2,5")).toBe(250);
    expect(parseCommission("1.25%")).toBe(125);
    expect(parseCommission("")).toBeNull();
    expect(parseCommission(null)).toBeNull();
    expect(parseCommission("150")).toBeNaN();
    expect(parseCommission("abc")).toBeNaN();
    expect(fmtCommission(250)).toBe("2,5%");
  });
  it("calcula sobre o valor total", () => {
    expect(commissionOf(1_000_000, 300)).toBe(30_000); // R$ 10.000 × 3% = R$ 300
    expect(commissionOf(123_957, 250)).toBe(3099);
  });
  it("vincula a venda pelo nome do vendedor (sem acento/maiúscula) ou por quem criou o orçamento", () => {
    const u = { id: "u1", name: "João Silva" };
    expect(saleBelongsTo({ seller: "joao silva ", quoteCreatedById: "x" }, u)).toBe(true);
    expect(saleBelongsTo({ seller: "Maria", quoteCreatedById: "u1" }, u)).toBe(false);
    expect(saleBelongsTo({ seller: null, quoteCreatedById: "u1" }, u)).toBe(true);
  });
});
