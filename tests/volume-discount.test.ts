import { describe, expect, it } from "vitest";
import { VOLUME_MIN_QTY, effectiveUnitPrice, volumeOffPct } from "@/modules/pricing/volume";
import { rowPricing, type MarkupProfileRule } from "@/modules/pricing/markup";

const lojista: MarkupProfileRule = { cardFeeBps: 0, extCommissionBps: 0, intCommissionBps: 0, taxBps: 1750, packagingBps: 0, financialBps: 0, otherBps: 0, idealMarginBps: 2000, minMarginBps: 1000 };

describe("desconto por quantidade", () => {
  it("vale a partir de 3 unidades do mesmo item", () => {
    expect(VOLUME_MIN_QTY).toBe(3);
    expect(effectiveUnitPrice(4960, 4276, 1)).toEqual({ unitCents: 4960, volume: false });
    expect(effectiveUnitPrice(4960, 4276, 2)).toEqual({ unitCents: 4960, volume: false });
    expect(effectiveUnitPrice(4960, 4276, 3)).toEqual({ unitCents: 4276, volume: true });
    expect(effectiveUnitPrice(4960, 4276, 10)).toEqual({ unitCents: 4276, volume: true });
  });
  it("sem preço de volume, ou se ele não for menor, mantém o preço normal", () => {
    expect(effectiveUnitPrice(4960, null, 5)).toEqual({ unitCents: 4960, volume: false });
    expect(effectiveUnitPrice(4960, 5000, 5)).toEqual({ unitCents: 4960, volume: false });
    expect(effectiveUnitPrice(null, 4276, 5)).toEqual({ unitCents: null, volume: false });
  });
  it("preço de volume = preço da margem mínima (Capa Vellora: custo R$ 31,00)", () => {
    const pr = rowPricing({ costCents: 3100, markup: null, profile: lojista, sitePriceCents: null });
    expect(pr.calc).toBe(4960);
    expect(pr.min).toBe(4276);
    expect(volumeOffPct(4960, 4276)).toBe(14);
  });
  it("Tabela pede atualizar quando o preço de volume publicado não bate com o mínimo", () => {
    expect(rowPricing({ costCents: 3100, markup: null, profile: lojista, sitePriceCents: 4960, siteVolumeCents: 4276 }).state).toBe("ok");
    expect(rowPricing({ costCents: 3100, markup: null, profile: lojista, sitePriceCents: 4960, siteVolumeCents: null }).state).toBe("desatualizado");
    expect(rowPricing({ costCents: 3100, markup: null, profile: lojista, sitePriceCents: 4960 }).state).toBe("ok"); // sem informação de volume: não muda
  });
});

describe("desconto por quantidade no carrinho todo", () => {
  it("3+ itens no carrinho, de qualquer produto, liberam o preço de volume", async () => {
    const { effectiveUnitPrice: eff, unitsToVolume } = await import("@/modules/pricing/volume");
    expect(eff(4960, 4276, 3)).toEqual({ unitCents: 4276, volume: true }); // 1 deste + 2 de outros produtos
    expect(unitsToVolume(1)).toBe(2); expect(unitsToVolume(3)).toBe(0); expect(unitsToVolume(5)).toBe(0);
  });
});
