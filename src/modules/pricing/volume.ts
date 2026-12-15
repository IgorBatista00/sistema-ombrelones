/** Desconto por quantidade (regra pura, usada no carrinho, no pedido e nas telas). */
export const VOLUME_MIN_QTY = 3;

/** Preço unitário efetivo: a partir de VOLUME_MIN_QTY unidades do mesmo item, vale o preço de volume (se for menor). */
export function effectiveUnitPrice(baseCents: number | null, volumeCents: number | null | undefined, quantity: number) {
  if (baseCents == null) return { unitCents: null, volume: false };
  if (volumeCents != null && volumeCents > 0 && volumeCents < baseCents && quantity >= VOLUME_MIN_QTY) return { unitCents: volumeCents, volume: true };
  return { unitCents: baseCents, volume: false };
}

/** % de desconto do preço de volume sobre o preço normal (para exibição). */
export const volumeOffPct = (baseCents: number, volumeCents: number) => Math.round(((baseCents - volumeCents) / baseCents) * 100);
