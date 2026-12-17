/** Conjuntos (kits) do site — regras puras. */
export const MAX_KIT_COMPONENTS = 6;
export type KitComponentStock = { variantId: string; quantity: number; madeToOrder: boolean; unavailable: boolean; onHand: number; reserved: number };

/**
 * Quantos conjuntos dá para montar com o estoque livre dos itens: o menor (livre ÷ qtd) entre eles.
 * Item sob encomenda não limita; item indisponível zera. Sem itens = 0.
 */
export function kitAvailable(components: KitComponentStock[]) {
  if (!components.length) return 0;
  let min = Infinity;
  for (const c of components) {
    if (c.unavailable) return 0;
    if (c.madeToOrder) continue;
    min = Math.min(min, Math.floor(Math.max(0, c.onHand - c.reserved) / Math.max(1, c.quantity)));
  }
  return min === Infinity ? null : min; // null = todos sob encomenda
}

/** Linhas de pedido → linhas por item do conjunto (somando quando o mesmo item aparece em mais de uma linha). */
export function expandKitLines<L extends { variantId: string; quantity: number }>(lines: L[], kits: Map<string, { variantId: string; quantity: number; sku: string; madeToOrder: boolean }[]>) {
  const out = new Map<string, { variantId: string; quantity: number; sku: string; madeToOrder: boolean }>();
  for (const l of lines) {
    const comps = kits.get(l.variantId);
    const parts = comps ? comps.map((c) => ({ ...c, quantity: c.quantity * l.quantity })) : [{ variantId: l.variantId, quantity: l.quantity, sku: (l as unknown as { sku?: string }).sku ?? l.variantId, madeToOrder: !!(l as unknown as { madeToOrder?: boolean }).madeToOrder }];
    for (const p of parts) {
      const cur = out.get(p.variantId);
      if (cur) cur.quantity += p.quantity; else out.set(p.variantId, { ...p });
    }
  }
  return [...out.values()];
}

/** Custo do conjunto = soma (custo do item × quantidade); null se algum item não tem custo. */
export function kitCost(parts: { costCents: number | null; quantity: number }[]) {
  if (!parts.length || parts.some((p) => p.costCents == null)) return null;
  return parts.reduce((a, p) => a + p.costCents! * p.quantity, 0);
}
