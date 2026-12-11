import { describe, expect, it } from "vitest";
import { WA_DESC_MAX, waDescription, waFileName } from "@/modules/products/whatsapp-rules";

const base = { name: "Ombrelone X", code: "OMB-01", description: null, color: null, heightMm: null, lengthMm: null, diameterMm: null, depthMm: null, frameMaterial: null, openingType: null, coverFeatures: null, weightG: null, warranty: null, variants: [] };

describe("catálogo WhatsApp", () => {
  it("só usa dados cadastrados e termina com o pedido de orçamento", () => {
    const t = waDescription({ ...base, diameterMm: 3000, frameMaterial: "Alumínio", openingType: "MANIVELA" });
    expect(t).toContain("• Estrutura: Alumínio");
    expect(t).toContain("• Abertura: Manivela");
    expect(t).not.toContain("Garantia");
    expect(t.endsWith("CEP de entrega.")).toBe(true);
  });
  it("lista tamanhos e cores só quando há mais de um", () => {
    const t = waDescription({ ...base, variants: [{ sizeLabel: "2 m", color: "Areia", finish: null }, { sizeLabel: "3 m", color: "Areia", finish: null }] });
    expect(t).toContain("• Tamanhos: 2 m, 3 m");
    expect(t).not.toContain("Cores");
  });
  it("corta descrições longas sem passar do limite", () => {
    const t = waDescription({ ...base, description: "palavra ".repeat(400), warranty: "1 ano" });
    expect(t.length).toBeLessThanOrEqual(WA_DESC_MAX);
    expect(t).toContain("…");
    expect(t).toContain("• Garantia: 1 ano");
  });
  it("nome do arquivo sem acentos", () => {
    expect(waFileName("PA50 05/036", "x")).toBe("PA50-05-036-whatsapp.jpg");
    expect(waFileName(null, "Guarda-sol Praia", 1)).toBe("Guarda-sol-Praia-2-whatsapp.jpg");
  });
});
