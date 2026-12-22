/** Dashboard de vendas (orçamentos aprovados): regras puras, sem banco. */

export type AbcClass = "A" | "B" | "C";

/**
 * Curva ABC: ordena pelo valor (maior primeiro) e classifica pelo acumulado ANTES do item:
 * A enquanto o acumulado anterior está abaixo de 80%, B até 95%, C o resto.
 * Assim o item que cruza os 80% ainda é A (o primeiro item é sempre A).
 */
export function abc<T>(rows: T[], value: (r: T) => number, cuts: [number, number] = [0.8, 0.95]) {
  const sorted = [...rows].sort((a, b) => value(b) - value(a));
  const total = sorted.reduce((s, r) => s + Math.max(0, value(r)), 0);
  let acc = 0;
  return sorted.map((r) => {
    const before = total ? acc / total : 0;
    acc += Math.max(0, value(r));
    const cls: AbcClass = before < cuts[0] ? "A" : before < cuts[1] ? "B" : "C";
    return { row: r, share: total ? Math.max(0, value(r)) / total : 0, cumulative: total ? acc / total : 0, cls };
  });
}

/** Resumo da curva: quantos em cada classe e quanto do total cada classe soma. */
export function abcSummary(classes: { cls: AbcClass; share: number }[]) {
  const out = { A: { count: 0, share: 0 }, B: { count: 0, share: 0 }, C: { count: 0, share: 0 } };
  for (const c of classes) { out[c.cls].count++; out[c.cls].share += c.share; }
  return out;
}

const UFS = new Set(["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"]);

/** Nome de cidade normalizado para agrupar ("são paulo " → "São Paulo"). */
export function cityName(s: string) {
  const small = new Set(["de", "da", "do", "das", "dos", "e"]);
  return s.trim().replace(/\s+/g, " ").toLowerCase().split(" ").map((w, i) => (i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}

/**
 * Cidade e UF: usa o cadastro do cliente quando tem; senão lê o campo "cidade" do orçamento,
 * que aceita "Cláudio/MG", "Cláudio - MG", "Cláudio, MG", "Cláudio MG" ou só a cidade.
 */
export function placeOf(client: { city?: string | null; state?: string | null } | null, snapshotCity: string | null | undefined): { city: string | null; uf: string | null } {
  const cUf = client?.state?.trim().toUpperCase();
  if (client?.city?.trim()) return { city: cityName(client.city), uf: cUf && UFS.has(cUf) ? cUf : null };
  const raw = (snapshotCity ?? "").trim();
  if (!raw) return { city: null, uf: cUf && UFS.has(cUf) ? cUf : null };
  const m = /^(.+?)\s*(?:[/,–-]\s*|\s+)([A-Za-z]{2})\.?$/.exec(raw);
  if (m && UFS.has(m[2].toUpperCase())) return { city: cityName(m[1]), uf: m[2].toUpperCase() };
  return { city: cityName(raw), uf: cUf && UFS.has(cUf) ? cUf : null };
}

/** Receita líquida de cada item: total do item menos a parte proporcional do desconto geral do orçamento. */
export function itemNet(items: { totalCents: number }[], extraDiscountCents: number) {
  const sum = items.reduce((s, i) => s + i.totalCents, 0);
  const extra = Math.min(Math.max(0, extraDiscountCents), sum);
  return items.map((i) => (sum ? i.totalCents - Math.round((extra * i.totalCents) / sum) : i.totalCents));
}

/** Chave do cliente: cadastro comercial, senão CNPJ/CPF, senão o nome. */
export function clientKey(q: { clientId: string | null; doc: string | null; name: string }) {
  if (q.clientId) return `c:${q.clientId}`;
  const d = (q.doc ?? "").replace(/\D/g, "");
  if (d.length >= 11) return `d:${d}`;
  return `n:${q.name.trim().toUpperCase().replace(/\s+/g, " ")}`;
}

/** Mediana (para valores que têm extremos). */
export function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/** Períodos rápidos do filtro: início (inclusive) e fim (exclusive) em UTC, pelo dia de São Paulo. */
export function periodRange(key: string, now = new Date()): { from: Date | null; to: Date | null; label: string } {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
  const [y, m] = day.split("-").map(Number);
  const at = (yy: number, mm: number, dd = 1) => new Date(Date.UTC(yy, mm - 1, dd, 3));
  const tomorrow = new Date(at(y, m, Number(day.slice(8))).getTime() + 86_400_000);
  switch (key) {
    case "mes": return { from: at(y, m), to: tomorrow, label: "Este mês" };
    case "mes-passado": return { from: at(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1), to: at(y, m), label: "Mês passado" };
    case "90d": return { from: new Date(tomorrow.getTime() - 90 * 86_400_000), to: tomorrow, label: "Últimos 90 dias" };
    case "ano": return { from: at(y, 1), to: tomorrow, label: `Ano de ${y}` };
    case "ano-passado": return { from: at(y - 1, 1), to: at(y, 1), label: `Ano de ${y - 1}` };
    case "tudo": return { from: null, to: null, label: "Todo o período" };
    default: return { from: new Date(tomorrow.getTime() - 365 * 86_400_000), to: tomorrow, label: "Últimos 12 meses" };
  }
}
