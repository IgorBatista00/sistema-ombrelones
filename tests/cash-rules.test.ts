import { describe, expect, it } from "vitest";
import { parseMoney } from "@/modules/finance/cash-rules";

describe("caixa: leitura de valores", () => {
  it("entende os formatos brasileiros e saldo negativo", () => {
    expect(parseMoney("12.345,67")).toBe(1234567);
    expect(parseMoney("R$ 1.000")).toBe(100000);
    expect(parseMoney("1000,5")).toBe(100050);
    expect(parseMoney("-500,00")).toBe(-50000);
    expect(parseMoney("250.5")).toBe(25050);
    expect(parseMoney(0)).toBe(0);
    expect(parseMoney("abc")).toBeNaN();
    expect(parseMoney("")).toBeNaN();
  });
});
