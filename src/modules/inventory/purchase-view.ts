import "server-only";
import { db } from "@/lib/db";
import { reverseAverageCost } from "./movements-rules";

/** Fornecedores e produtos para o formulário de compra. Com `purchaseId`, mostra saldo e médio "sem esta nota" (para alterar). */
export async function purchaseFormData(purchaseId?: string) {
  const [suppliers, variants, purchase] = await Promise.all([
    db.supplier.findMany({ where: { isActive: true }, orderBy: { legalName: "asc" }, select: { id: true, legalName: true, tradeName: true } }),
    db.productVariant.findMany({
      where: { availability: { not: "MADE_TO_ORDER" }, product: { deletedAt: null } },
      orderBy: { sku: "asc" },
      select: { id: true, sku: true, product: { select: { name: true, costFinalCents: true, suppliers: { where: { isPrincipal: true }, select: { supplierId: true, ipiBps: true } } } }, stock: { select: { onHand: true, avgCostCents: true, lastCostCents: true } } },
    }),
    purchaseId ? db.purchase.findUnique({ where: { id: purchaseId }, include: { items: true } }) : null,
  ]);
  const inNote = new Map((purchase?.items ?? []).map((i) => [i.variantId, i]));
  // fornecedor inativo que está na nota continua na lista
  if (purchase && !suppliers.some((s) => s.id === purchase.supplierId)) {
    const s = await db.supplier.findUnique({ where: { id: purchase.supplierId }, select: { id: true, legalName: true, tradeName: true } });
    if (s) suppliers.push(s);
  }
  return {
    purchase,
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.tradeName ?? s.legalName })),
    variants: variants.map((v) => {
      const onHand = v.stock?.onHand ?? 0, avg = v.stock?.avgCostCents ?? (v.stock?.onHand ? v.product.costFinalCents : null);
      const it = inNote.get(v.id);
      const back = it ? reverseAverageCost(onHand, avg, it.quantity, it.unitTotalCents, it.avgBeforeCents) : null;
      return {
        id: v.id, sku: v.sku, name: v.product.name, onHand: back ? back.stock : onHand, avgCostCents: back ? back.avgCents : avg, lastCostCents: v.stock?.lastCostCents ?? null,
        principalSupplierId: v.product.suppliers[0]?.supplierId ?? null, ipiBps: v.product.suppliers[0]?.ipiBps ?? null,
      };
    }),
  };
}
