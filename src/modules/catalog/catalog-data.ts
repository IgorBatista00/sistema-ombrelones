import "server-only";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/app-url";
import { categoryRank } from "@/modules/pricing/category-order";
import { compareNatural } from "@/modules/pricing/table";
import { tablePricesFor } from "@/modules/pricing/sales-tables";
import { getUnitPrices } from "@/modules/pricing";
import type { CatalogItem } from "./catalog-pdf";

/**
 * Itens do catálogo, direto do cadastro: só produtos ativos (os que aparecem na loja), com foto, descrição
 * e as opções ativas. Com tabela de venda, entram só os produtos que têm valor nela, com o total (IPI incluso).
 */
export type CatalogPrices = { mode: "none" } | { mode: "site" } | { mode: "table"; salesTableId: string };

export async function catalogItems(opts: { prices: CatalogPrices; categories?: string[] }): Promise<CatalogItem[]> {
  const prices = opts.prices.mode === "table" ? await tablePricesFor(opts.prices.salesTableId) : null;
  const products = await db.product.findMany({
    where: { deletedAt: null, isActive: true, ...(opts.categories?.length ? { category: { slug: { in: opts.categories } } } : {}) },
    select: {
      id: true, code: true, name: true, slug: true, description: true, category: { select: { name: true, slug: true } },
      images: { orderBy: { position: "asc" }, select: { url: true }, take: 1 },
      variants: { where: { isActive: true }, orderBy: { position: "asc" }, select: { id: true, sku: true, name: true } },
      _count: { select: { kitItems: true } },
    },
  });
  const sitePrices = opts.prices.mode === "site" ? await getUnitPrices(products.flatMap((p) => p.variants.map((v) => v.id))) : null;
  const site = appUrl().replace(/\/$/, "");
  const items = products.flatMap((p): CatalogItem[] => {
    let vs = p.variants;
    if (prices) vs = vs.filter((v) => prices.has(v.id));
    if (!vs.length) return [];
    const multi = p.variants.length > 1;
    const options = vs.map((v) => ({ label: multi ? v.name : null, priceCents: prices?.get(v.id) ?? sitePrices?.get(v.id) ?? null }));
    if (multi) options.sort((a, b) => compareNatural(a.label ?? "", b.label ?? ""));
    return [{
      category: p.category.name, name: p.name, code: p.code || vs[0].sku, description: p.description, image: p.images[0]?.url ?? null,
      url: `${site}/produtos/${p.slug}?utm_source=catalogo&utm_medium=qrcode`,
      noBase: p.category.slug.startsWith("ombrelones") && p._count.kitItems === 0, options,
    }];
  });
  items.sort((a, b) => categoryRank(a.category) - categoryRank(b.category) || a.category.localeCompare(b.category, "pt-BR") || compareNatural(a.name, b.name));
  return items;
}
