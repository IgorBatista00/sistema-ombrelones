import "server-only";
import { db } from "@/lib/db";
import { mlSalesView, range } from "@/modules/mercadolivre/service";
import { spDay } from "@/modules/purchase-orders/rules";

/**
 * Faturamento por canal, no mesmo período (dias de São Paulo, de/até inclusivos):
 *  - Vendas diretas: orçamentos fechados (vendas ativas do Financeiro), pela data de fechamento;
 *  - Site: pedidos da loja confirmados ou pagos (não cancelados), pela data do pedido;
 *  - Mercado Livre: vendas não canceladas, valor dos produtos (sem tarifas), pela data da venda.
 */
export type ChannelKey = "direto" | "site" | "ml";
export const CHANNELS: { key: ChannelKey; label: string; hint: string }[] = [
  { key: "direto", label: "Vendas diretas", hint: "orçamentos fechados" },
  { key: "site", label: "Site", hint: "pedidos confirmados ou pagos" },
  { key: "ml", label: "Mercado Livre", hint: "valor dos produtos, sem tarifas" },
];

export const PERIODS = [["mes", "Mês atual"], ["mesant", "Mês anterior"], ["7", "7 dias"], ["30", "30 dias"], ["90", "90 dias"]] as const;
export type PeriodKey = (typeof PERIODS)[number][0];
const isIso = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));

/** Período do topo do Dashboard: de/até digitados, mês atual/anterior ou últimos N dias (dias de São Paulo). */
export function dashboardPeriod(sp: { dias?: string; de?: string; ate?: string }, now = new Date()) {
  const today = spDay(now);
  if (isIso(sp.de) && isIso(sp.ate)) {
    let [de, ate] = [sp.de!, sp.ate!]; if (de > ate) [de, ate] = [ate, de];
    return { key: "custom" as const, de, ate, label: "Período escolhido" };
  }
  const key: PeriodKey = PERIODS.find(([k]) => k === sp.dias)?.[0] ?? "30";
  if (key === "mes") return { key, de: `${today.slice(0, 8)}01`, ate: today, label: "Mês atual" };
  if (key === "mesant") {
    const [y, m] = today.split("-").map(Number);
    const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    const mm = String(pm).padStart(2, "0");
    return { key, de: `${py}-${mm}-01`, ate: `${py}-${mm}-${String(last).padStart(2, "0")}`, label: "Mês anterior" };
  }
  const days = Number(key);
  return { key, de: spDay(new Date(now.getTime() - (days - 1) * 86_400_000)), ate: today, label: `Últimos ${days} dias` };
}

type Top = { key: string; code: string; name: string; quantity: number; totalCents: number; channels: Set<ChannelKey> };

export async function channelSales(de: string, ate: string) {
  const when = range(de, ate);
  const [sales, orders, ml, clientsCount, siteAccounts] = await Promise.all([
    db.sale.findMany({
      where: { status: "ATIVA", closedAt: when },
      select: { totalCents: true, clientName: true, clientDoc: true, quote: { select: { clientId: true, items: { select: { code: true, name: true, quantity: true, totalCents: true } } } } },
    }),
    db.order.findMany({
      where: { createdAt: when, commercialStatus: { not: "CANCELED" }, OR: [{ financialStatus: "PAID" }, { commercialStatus: "CONFIRMED" }] },
      select: { companyId: true, totalCents: true, subtotalCents: true, discountCents: true, items: { select: { sku: true, productName: true, quantity: true, totalCents: true } } },
    }),
    mlSalesView({ de, ate }),
    db.client.count(),
    db.company.count({ where: { status: "ACTIVE" } }),
  ]);
  const mlRows = ml.rows.filter((r) => !r.cancelled);

  const by: Record<ChannelKey, { cents: number; count: number }> = {
    direto: { cents: sales.reduce((a, s) => a + s.totalCents, 0), count: sales.length },
    // total do pedido inclui o frete quando já cotado; para comparar canais usamos só os produtos
    site: { cents: orders.reduce((a, o) => a + Math.max(0, o.subtotalCents - o.discountCents), 0), count: orders.length },
    ml: { cents: mlRows.reduce((a, r) => a + r.product, 0), count: mlRows.length },
  };
  const totalCents = by.direto.cents + by.site.cents + by.ml.cents;
  const count = by.direto.count + by.site.count + by.ml.count;

  // clientes distintos que compraram (cada canal identifica o cliente de um jeito)
  const buyers = new Set<string>();
  for (const s of sales) buyers.add(s.quote?.clientId ? `c:${s.quote.clientId}` : s.clientDoc ? `d:${s.clientDoc.replace(/\W/g, "")}` : `n:${s.clientName.trim().toLowerCase()}`);
  for (const o of orders) buyers.add(`s:${o.companyId}`);
  for (const r of mlRows) buyers.add(r.buyer ? `ml:${r.buyer}` : `mlo:${r.orderId}`);

  // produtos mais vendidos, somando os três canais
  const top = new Map<string, Top>();
  const add = (code: string | null, name: string, quantity: number, cents: number, ch: ChannelKey) => {
    const key = (code || name).trim().toUpperCase();
    const t = top.get(key) ?? { key, code: code ?? "", name, quantity: 0, totalCents: 0, channels: new Set<ChannelKey>() };
    t.quantity += quantity; t.totalCents += cents; t.channels.add(ch); top.set(key, t);
  };
  for (const s of sales) for (const i of s.quote?.items ?? []) add(i.code, i.name, i.quantity, i.totalCents, "direto");
  for (const o of orders) for (const i of o.items) add(i.sku, i.productName, i.quantity, i.totalCents, "site");
  for (const r of mlRows) for (const l of r.lines) add(l.sku, l.listingTitle ?? l.title, l.quantity, l.productCents, "ml");

  return {
    de, ate, totalCents, count,
    avgTicketCents: count ? Math.round(totalCents / count) : 0,
    channels: CHANNELS.map((c) => ({ ...c, ...by[c.key], shareBps: totalCents ? Math.round((by[c.key].cents / totalCents) * 10_000) : 0, ticketCents: by[c.key].count ? Math.round(by[c.key].cents / by[c.key].count) : 0 })),
    buyers: buyers.size, clientsCount, siteAccounts,
    topProducts: [...top.values()].sort((a, b) => b.totalCents - a.totalCents || b.quantity - a.quantity).slice(0, 8).map((t) => ({ ...t, channels: [...t.channels] })),
  };
}

/** Meses (AAAA-MM) terminando no mês de hoje, do mais antigo ao atual (São Paulo). */
export function lastMonths(n: number, now = new Date()) {
  const [y, m] = spDay(now).split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const t = y * 12 + (m - 1) - (n - 1 - i);
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  });
}
export const MONTH_OPTIONS = [6, 12, 24] as const;

/** Faturamento mês a mês por canal (mesmas regras do "Faturamento por canal"). */
export async function monthlyRevenue(n: number, now = new Date()) {
  const months = lastMonths(n, now);
  const de = `${months[0]}-01`, ate = spDay(now);
  const when = range(de, ate);
  const [sales, orders, ml] = await Promise.all([
    db.sale.findMany({ where: { status: "ATIVA", closedAt: when }, select: { totalCents: true, closedAt: true } }),
    db.order.findMany({ where: { createdAt: when, commercialStatus: { not: "CANCELED" }, OR: [{ financialStatus: "PAID" }, { commercialStatus: "CONFIRMED" }] }, select: { createdAt: true, subtotalCents: true, discountCents: true } }),
    mlSalesView({ de, ate }),
  ]);
  const by = new Map(months.map((k) => [k, { month: k, direto: 0, site: 0, ml: 0, count: 0 }]));
  const put = (d: Date | null, ch: ChannelKey, cents: number) => { const r = d && by.get(spDay(d).slice(0, 7)); if (r) { r[ch] += cents; r.count++; } };
  for (const s of sales) put(s.closedAt, "direto", s.totalCents);
  for (const o of orders) put(o.createdAt, "site", Math.max(0, o.subtotalCents - o.discountCents));
  for (const r of ml.rows) if (!r.cancelled) put(r.saleDate, "ml", r.product);
  return [...by.values()].map((r) => ({ ...r, total: r.direto + r.site + r.ml }));
}
