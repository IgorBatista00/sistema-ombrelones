import { describe, expect, it } from "vitest";
import { productOffers, productProperties } from "@/modules/catalog/structured-data";

const base = { sku: "A-1", name: null, priceCents: 4960, volumePriceCents: null };
describe("dados estruturados do produto", () => {
  it("oferta com preço, moeda, estoque e vendedor", () => {
    const r = productOffers([{ ...base, availability: { state: "in_stock", available: 7 } }], "https://x/p", "Ombrelar", 3) as { offers: Record<string, unknown> };
    expect(r.offers).toMatchObject({ "@type": "Offer", price: "49.60", priceCurrency: "BRL", availability: "https://schema.org/InStock", seller: { name: "Ombrelar" } });
  });
  it("sem preço não inventa oferta; várias variações viram faixa de preço", () => {
    expect(productOffers([{ ...base, priceCents: null, availability: { state: "in_stock", available: 1 } }], "u", "O", 3)).toEqual({});
    const r = productOffers([{ ...base, availability: { state: "out_of_stock" } }, { ...base, sku: "A-2", priceCents: 9000, availability: { state: "made_to_order", leadTimeDays: 20 } }], "u", "O", 3) as { offers: Record<string, unknown> };
    expect(r.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: "49.60", highPrice: "90.00", offerCount: 2 });
  });
  it("desconto por quantidade entra como preço a partir de 3 itens", () => {
    const r = productOffers([{ ...base, volumePriceCents: 4276, availability: { state: "in_stock", available: 2 } }], "u", "O", 3) as { offers: { priceSpecification: { price: string; eligibleQuantity?: { minValue: number } }[] } };
    expect(r.offers.priceSpecification[1]).toMatchObject({ price: "42.76", eligibleQuantity: { minValue: 3 } });
  });
  it("ficha técnica só com campos preenchidos", () => {
    expect(productProperties([["Altura", "2,5 m"], ["Peso", null]])).toEqual([{ "@type": "PropertyValue", name: "Altura", value: "2,5 m" }]);
  });
});
