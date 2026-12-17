/** Desconto por quantidade (regra pura, usada no carrinho, no pedido e nas telas). */
export const VOLUME_MIN_QTY = 3;

/**
 * Preço unitário efetivo: com VOLUME_MIN_QTY ou mais itens NO CARRINHO (somando todos os produtos, não precisa ser o mesmo),
 * cada item sai pelo seu preço de volume (se for menor). `cartUnits` = total de unidades do carrinho.
 */
export function effectiveUnitPrice(baseCents: number | null, volumeCents: number | null | undefined, cartUnits: number) {
  if (baseCents == null) return { unitCents: null, volume: false };
  if (volumeCents != null && volumeCents > 0 && volumeCents < baseCents && cartUnits >= VOLUME_MIN_QTY) return { unitCents: volumeCents, volume: true };
  return { unitCents: baseCents, volume: false };
}

/** % de desconto do preço de volume sobre o preço normal (para exibição). */
export const volumeOffPct = (baseCents: number, volumeCents: number) => Math.round(((baseCents - volumeCents) / baseCents) * 100);

/** Quantos itens faltam no carrinho para liberar o desconto (0 = já vale). */
export const unitsToVolume = (cartUnits: number) => Math.max(0, VOLUME_MIN_QTY - cartUnits);
