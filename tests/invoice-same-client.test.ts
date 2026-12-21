import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
import { sameClient } from "@/modules/finance/billing";

describe("mesma NF em mais de uma venda", () => {
  it("vale para o mesmo cliente (CNPJ ou nome) e não para outro", () => {
    expect(sameClient({ clientName: "MERIDA MOVEIS LTDA", clientDoc: "12.345.678/0001-90" }, { clientName: "Mérida Móveis", clientDoc: "12345678000190" })).toBe(true);
    expect(sameClient({ clientName: "Mérida  Móveis LTDA", clientDoc: null }, { clientName: "MERIDA MOVEIS LTDA", clientDoc: null })).toBe(true);
    expect(sameClient({ clientName: "MERIDA MOVEIS LTDA", clientDoc: "12345678000190" }, { clientName: "MERIDA MOVEIS LTDA", clientDoc: "98765432000110" })).toBe(false);
    expect(sameClient({ clientName: "Caboose Moveis", clientDoc: null }, { clientName: "MERIDA MOVEIS LTDA", clientDoc: null })).toBe(false);
  });
});
