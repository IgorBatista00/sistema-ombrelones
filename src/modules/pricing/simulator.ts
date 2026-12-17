import "server-only";
import { db } from "@/lib/db";
import { getUnitPrices } from "./index";
import { compareNatural } from "./table";
import { categoryRank } from "./category-order";
import { kitCostsByProduct } from "@/modules/products/kits";

export type SimRow = {
  id: string; productId: string; code: string; sku: string; name: string; variant: string | null; category: string; image: string | null;
  avgCostCents: number | null; costFinalCents: number | null; sitePriceCents: number | null; onHand: number;
};

/** Itens para o simulador "Lojista Tabela": só leitura (nada é gravado em outras abas). */
export async function simulatorRows(): Promise<{ rows: SimRow[]; categories: string[] }> {
  const products = await db.product.findMany({
    where: { deletedAt: null },
    orderBy: [{ code: "asc" }, { name: "asc" }],
    select: {
      id: true, code: true, name: true, costFinalCents: true, category: { select: { name: true } },
      images: { orderBy: { position: "asc" }, select: { url: true, variantId: true }, take: 8 },
      variants: { where: { isActive: true }, orderBy: { position: "asc" }, select: { id: true, sku: true, name: true, stock: { select: { avgCostCents: true, onHand: true } } } },
    },
  });
  const [prices, kitFinal, kitAvg] = await Promise.all([getUnitPrices(products.flatMap((p) => p.variants.map((v) => v.id))), kitCostsByProduct(products.map((p) => p.id), "final"), kitCostsByProduct(products.map((p) => p.id), "medio")]);
  const rows: SimRow[] = products.flatMap((p) => p.variants.map((v) => ({
    id: v.id, productId: p.id, code: p.code ?? "", sku: v.sku, name: p.name, variant: p.variants.length > 1 ? v.name : null, category: p.category.name,
    image: p.images.find((i) => i.variantId === v.id)?.url ?? p.images[0]?.url ?? null,
    // conjunto do site: custos pela soma dos itens
    avgCostCents: kitAvg.has(p.id) ? kitAvg.get(p.id) ?? null : v.stock?.avgCostCents ?? null, costFinalCents: kitFinal.has(p.id) ? kitFinal.get(p.id) ?? null : p.costFinalCents, sitePriceCents: prices.get(v.id) ?? null, onHand: v.stock?.onHand ?? 0,
  })));
  // categoria na ordem de importância; dentro dela, nome + medida em ordem natural (2,00 < 2,40 < 3,00 < 3,50)
  rows.sort((a, b) => categoryRank(a.category) - categoryRank(b.category) || a.category.localeCompare(b.category, "pt-BR") || compareNatural(`${a.name} ${a.variant ?? ""}`, `${b.name} ${b.variant ?? ""}`) || a.code.localeCompare(b.code, "pt-BR"));
  return { rows, categories: [...new Set(rows.map((r) => r.category))] }; // já na ordem padrão
}
