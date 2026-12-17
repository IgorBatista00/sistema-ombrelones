/** Contas do simulador (puras, usadas na tela). Percentuais em número (ex.: 8.5 = 8,5%). */
export type Fees = { taxPct: number; others: { name: string; pct: number }[] };
const n0 = (v: number) => (Number.isFinite(v) ? v : 0);
export const feesPct = (f: Fees) => n0(f.taxPct) + f.others.reduce((a, o) => a + n0(o.pct), 0);

/**
 * Lucro = venda − custo − (imposto + taxas) sobre a venda. Margem = lucro ÷ venda.
 * IPI é "por fora": soma ao valor de venda e é repassado ao cliente (não entra no lucro). Ver withIpi.
 */
export function margin(priceCents: number | null, costCents: number | null, f: Fees) {
  if (priceCents == null || priceCents <= 0 || costCents == null) return null;
  const taxCents = Math.round(priceCents * n0(f.taxPct) / 100);
  const otherCents = Math.round(priceCents * (feesPct(f) - n0(f.taxPct)) / 100);
  const profitCents = priceCents - costCents - taxCents - otherCents;
  return { taxCents, otherCents, profitCents, marginPct: (profitCents / priceCents) * 100, markupX: costCents > 0 ? priceCents / costCents : null };
}

/** Preço para atingir a margem desejada: custo ÷ (1 − imposto − taxas − margem). null se a soma passar de 100%. */
export function priceForMargin(costCents: number | null, f: Fees, targetPct: number) {
  if (costCents == null || costCents <= 0) return null;
  const k = 1 - (feesPct(f) + targetPct) / 100;
  return k > 0 ? Math.ceil(costCents / k) : null;
}

/** IPI de um conjunto: média das alíquotas dos itens, ponderada pelo valor de cada item (preço avulso; sem preço, o custo). */
export function kitIpiPct(parts: { weightCents: number | null; ipiPct: number }[]) {
  const w = parts.reduce((a, p) => a + (p.weightCents ?? 0), 0);
  if (w <= 0) return parts.length ? parts.reduce((a, p) => a + n0(p.ipiPct), 0) / parts.length : 0;
  return parts.reduce((a, p) => a + (p.weightCents ?? 0) * n0(p.ipiPct), 0) / w;
}

/** Valor total para o cliente: valor de venda + IPI (%) do produto, cobrado por fora. */
export function withIpi(priceCents: number | null, ipiPct: number) {
  if (priceCents == null) return null;
  const ipiCents = Math.round(priceCents * n0(ipiPct) / 100);
  return { ipiCents, totalCents: priceCents + ipiCents };
}

/**
 * IPI do conjunto item a item: o preço do conjunto é dividido entre os itens na proporção do valor de cada um
 * (preço avulso × qtd; sem preço, o custo) e cada parte paga o IPI do seu produto.
 */
export function kitIpi(priceCents: number | null, parts: { weightCents: number | null; ipiPct: number }[]) {
  const w = parts.reduce((a, p) => a + Math.max(0, p.weightCents ?? 0), 0);
  let used = 0;
  const allocs = parts.map((p, i) => {
    if (priceCents == null) return null;
    const share = w > 0 ? Math.max(0, p.weightCents ?? 0) / w : 1 / parts.length;
    const v = i === parts.length - 1 ? priceCents - used : Math.round(priceCents * share);
    used += v; return v;
  });
  const ipi = allocs.map((a, i) => (a == null ? null : Math.round((a * n0(parts[i].ipiPct)) / 100)));
  const ipiCents = ipi.reduce<number>((a, v) => a + (v ?? 0), 0);
  return { allocs, ipi, ipiCents, totalCents: priceCents == null ? null : priceCents + ipiCents, effPct: priceCents ? (ipiCents / priceCents) * 100 : 0 };
}
