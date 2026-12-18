/**
 * Dados estruturados (schema.org) que buscadores e assistentes de IA leem para entender e recomendar o produto.
 * Regra: só dado real do cadastro. Sem preço → sem oferta; nada é estimado.
 */
import type { AvailabilityInfo } from "@/modules/inventory/availability";

type V = { sku: string; name: string | null; color?: string | null; sizeLabel?: string | null; availability: AvailabilityInfo; priceCents: number | null; volumePriceCents?: number | null };

const SCHEMA_AVAIL: Record<AvailabilityInfo["state"], string> = {
  in_stock: "https://schema.org/InStock",
  made_to_order: "https://schema.org/MadeToOrder",
  out_of_stock: "https://schema.org/OutOfStock",
  unavailable: "https://schema.org/Discontinued",
};
const reais = (c: number) => (c / 100).toFixed(2);

export function productOffers(variants: V[], url: string, seller: string, volumeMinQty: number) {
  const offers = variants.filter((v) => v.priceCents != null && v.availability.state !== "unavailable").map((v) => ({
    "@type": "Offer",
    url,
    sku: v.sku,
    ...(variants.length > 1 && v.name ? { name: v.name } : {}),
    price: reais(v.priceCents!),
    priceCurrency: "BRL",
    availability: SCHEMA_AVAIL[v.availability.state],
    ...(v.availability.state === "made_to_order" && v.availability.leadTimeDays ? { deliveryLeadTime: { "@type": "QuantitativeValue", value: v.availability.leadTimeDays, unitCode: "DAY" } } : {}),
    itemCondition: "https://schema.org/NewCondition",
    seller: { "@type": "Organization", name: seller },
    ...(v.volumePriceCents != null ? { priceSpecification: [
      { "@type": "UnitPriceSpecification", price: reais(v.priceCents!), priceCurrency: "BRL" },
      { "@type": "UnitPriceSpecification", price: reais(v.volumePriceCents), priceCurrency: "BRL", eligibleQuantity: { "@type": "QuantitativeValue", minValue: volumeMinQty, unitText: "itens no carrinho (podem ser produtos diferentes)" } },
    ] } : {}),
  }));
  if (!offers.length) return {};
  if (offers.length === 1) return { offers: offers[0] };
  const ps = offers.map((o) => Number(o.price));
  return { offers: { "@type": "AggregateOffer", priceCurrency: "BRL", lowPrice: Math.min(...ps).toFixed(2), highPrice: Math.max(...ps).toFixed(2), offerCount: offers.length, offers } };
}

/** Ficha técnica como propriedades (só as preenchidas). */
export const productProperties = (specs: [string, string | null | undefined][]) =>
  specs.filter(([, v]) => v).map(([name, value]) => ({ "@type": "PropertyValue", name, value }));
