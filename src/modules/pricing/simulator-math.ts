/** Contas do simulador (puras, usadas na tela). Percentuais em número (ex.: 8.5 = 8,5%). */
export type Fees = { taxPct: number; others: { name: string; pct: number }[] };
export const feesPct = (f: Fees) => (Number.isFinite(f.taxPct) ? f.taxPct : 0) + f.others.reduce((a, o) => a + (Number.isFinite(o.pct) ? o.pct : 0), 0);

/** Lucro = venda − custo − (imposto + taxas) sobre a venda. Margem = lucro ÷ venda. */
export function margin(priceCents: number | null, costCents: number | null, f: Fees) {
  if (priceCents == null || priceCents <= 0 || costCents == null) return null;
  const taxCents = Math.round(priceCents * (f.taxPct || 0) / 100);
  const otherCents = Math.round(priceCents * (feesPct(f) - (f.taxPct || 0)) / 100);
  const profitCents = priceCents - costCents - taxCents - otherCents;
  return { taxCents, otherCents, profitCents, marginPct: (profitCents / priceCents) * 100, markupX: costCents > 0 ? priceCents / costCents : null };
}

/** Preço para atingir a margem desejada: custo ÷ (1 − imposto − taxas − margem). null se a soma passar de 100%. */
export function priceForMargin(costCents: number | null, f: Fees, targetPct: number) {
  if (costCents == null || costCents <= 0) return null;
  const k = 1 - (feesPct(f) + targetPct) / 100;
  return k > 0 ? Math.ceil(costCents / k) : null;
}
