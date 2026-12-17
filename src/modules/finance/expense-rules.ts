/** Saídas (contas a pagar) — regras puras. Datas como "AAAA-MM-DD" (dia no fuso de Brasília). */
export const DEFAULT_EXPENSE_CATEGORIES = [
  "Mercadoria / fornecedores", "Frete e transporte", "Impostos e taxas", "Aluguel", "Energia, água e internet",
  "Salários e encargos", "Marketing e anúncios", "Tarifas bancárias e de cartão", "Manutenção", "Outras despesas",
];
export type RepeatMode = "none" | "installments" | "monthly";

/** Soma meses mantendo o dia; se o mês não tiver o dia (ex.: 31), usa o último dia do mês. */
export function addMonths(isoDay: string, months: number) {
  const [y, m, d] = isoDay.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/**
 * Gera as saídas de um lançamento:
 * - none: uma saída;
 * - installments: valor total dividido em N parcelas mensais (a última absorve o arredondamento);
 * - monthly: o mesmo valor repetido por N meses (ex.: aluguel).
 */
export function buildExpenseSeries(amountCents: number, firstDue: string, mode: RepeatMode, n: number) {
  const count = mode === "none" ? 1 : Math.max(1, Math.min(60, Math.trunc(n) || 1));
  if (count === 1) return [{ dueDate: firstDue, amountCents, label: null as string | null }];
  const base = mode === "installments" ? Math.floor(amountCents / count) : amountCents;
  const rest = mode === "installments" ? amountCents - base * count : 0;
  return Array.from({ length: count }, (_, i) => ({ dueDate: addMonths(firstDue, i), amountCents: base + (i === count - 1 ? rest : 0), label: `${i + 1}/${count}` }));
}

export type ExpenseState = "paga" | "vencida" | "vence_hoje" | "a_pagar";
export const EXPENSE_STATE_LABEL: Record<ExpenseState, string> = { paga: "Paga", vencida: "Vencida", vence_hoje: "Vence hoje", a_pagar: "A pagar" };
export function expenseState(e: { status: "A_PAGAR" | "PAGA"; dueDay: string }, today: string): ExpenseState {
  if (e.status === "PAGA") return "paga";
  return e.dueDay < today ? "vencida" : e.dueDay === today ? "vence_hoje" : "a_pagar";
}

/** Indicadores: em aberto (total, vencidas, próximos 7 dias) e pago (no conjunto filtrado), por categoria. */
export function expenseSummary(rows: { status: "A_PAGAR" | "PAGA"; dueDay: string; amountCents: number; paidCents: number | null; category: string }[], today: string) {
  const open = rows.filter((r) => r.status === "A_PAGAR"), paid = rows.filter((r) => r.status === "PAGA");
  const in7 = addDays(today, 7);
  const byCat = new Map<string, number>();
  for (const r of paid) byCat.set(r.category, (byCat.get(r.category) ?? 0) + (r.paidCents ?? r.amountCents));
  return {
    open: open.reduce((a, r) => a + r.amountCents, 0), openCount: open.length,
    overdue: open.filter((r) => r.dueDay < today).reduce((a, r) => a + r.amountCents, 0), overdueCount: open.filter((r) => r.dueDay < today).length,
    next7: open.filter((r) => r.dueDay >= today && r.dueDay <= in7).reduce((a, r) => a + r.amountCents, 0),
    paid: paid.reduce((a, r) => a + (r.paidCents ?? r.amountCents), 0), paidCount: paid.length,
    byCategory: [...byCat.entries()].map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents),
  };
}
export function addDays(isoDay: string, days: number) {
  const d = new Date(`${isoDay}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------
// Despesa fixa x variável
// ---------------------------------------------------------------------
export type ExpenseNature = "FIXA" | "VARIAVEL";
export const NATURE_LABEL: Record<ExpenseNature, string> = { FIXA: "Fixa", VARIAVEL: "Variável" };
/** Tipo padrão das categorias que já vêm no sistema (fixa = valor que se repete todo mês independente das vendas). */
export const DEFAULT_CATEGORY_NATURE: Record<string, ExpenseNature> = {
  "Aluguel": "FIXA", "Energia, água e internet": "FIXA", "Salários e encargos": "FIXA", "Manutenção": "VARIAVEL",
  "Mercadoria / fornecedores": "VARIAVEL", "Frete e transporte": "VARIAVEL", "Impostos e taxas": "VARIAVEL", "Marketing e anúncios": "VARIAVEL",
  "Tarifas bancárias e de cartão": "VARIAVEL", "Outras despesas": "VARIAVEL",
};
export const isNature = (v: unknown): v is ExpenseNature => v === "FIXA" || v === "VARIAVEL";
/** Tipo efetivo: o da saída, senão o da categoria, senão variável. */
export function natureOf(e: { nature?: string | null; category: string }, map: Record<string, ExpenseNature>): ExpenseNature {
  return isNature(e.nature) ? e.nature : map[e.category] ?? DEFAULT_CATEGORY_NATURE[e.category] ?? "VARIAVEL";
}
/** Fixas x variáveis: em aberto e pago (no conjunto filtrado). */
export function natureSummary(rows: { status: "A_PAGAR" | "PAGA"; amountCents: number; paidCents: number | null; nature: ExpenseNature }[]) {
  const z = () => ({ open: 0, paid: 0, count: 0 });
  const out = { FIXA: z(), VARIAVEL: z() };
  for (const r of rows) { const o = out[r.nature]; o.count++; if (r.status === "PAGA") o.paid += r.paidCents ?? r.amountCents; else o.open += r.amountCents; }
  return out;
}
