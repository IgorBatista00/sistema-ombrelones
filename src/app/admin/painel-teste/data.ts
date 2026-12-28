import "server-only";
import { db } from "@/lib/db";
import { channelSales, monthlyRevenue } from "@/modules/admin/channel-sales";
import { mlSalesView, range } from "@/modules/mercadolivre/service";
import { spDay } from "@/modules/purchase-orders/rules";

/**
 * PAINEL (TESTE) — dados só de leitura, a partir das mesmas regras do Dashboard.
 * Tudo deste teste fica na pasta src/app/admin/painel-teste + 1 linha no menu: para remover, apague os dois.
 */
const DAY = 86_400_000;
const isoToUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const utcToIso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Período anterior do mesmo tamanho (para comparar). */
export function previousPeriod(de: string, ate: string) {
  const len = Math.round((isoToUtc(ate) - isoToUtc(de)) / DAY) + 1;
  return { de: utcToIso(isoToUtc(de) - len * DAY), ate: utcToIso(isoToUtc(de) - DAY) };
}

async function visits(de: string, ate: string) {
  const when = range(de, ate);
  const [v] = await db.$queryRaw<{ visits: bigint; visitors: bigint }[]>`
    SELECT count(*) FILTER (WHERE "entry") AS visits, count(DISTINCT visitor) AS visitors
    FROM "PageView" WHERE "createdAt" >= ${when.gte} AND "createdAt" < ${when.lt} AND source <> 'interno'`;
  return { visits: Number(v?.visits ?? 0), visitors: Number(v?.visitors ?? 0) };
}

/** Visitas ao site por dia da semana × hora (horário de Brasília). */
async function heatmap(de: string, ate: string) {
  const when = range(de, ate);
  const rows = await db.$queryRaw<{ dow: number; hour: number; n: bigint }[]>`
    SELECT extract(dow FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::int AS dow,
           extract(hour FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::int AS hour, count(*) AS n
    FROM "PageView" WHERE "entry" AND "createdAt" >= ${when.gte} AND "createdAt" < ${when.lt}
    GROUP BY 1, 2`;
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const r of rows) grid[r.dow][r.hour] = Number(r.n);
  return grid;
}

/** Últimas vendas dos três canais. */
async function recent(de: string, ate: string) {
  const when = range(de, ate);
  const [sales, orders, ml] = await Promise.all([
    db.sale.findMany({ where: { status: "ATIVA", closedAt: when }, orderBy: { closedAt: "desc" }, take: 8, select: { id: true, code: true, clientName: true, totalCents: true, closedAt: true } }),
    db.order.findMany({ where: { createdAt: when, commercialStatus: { not: "CANCELED" }, OR: [{ financialStatus: "PAID" }, { commercialStatus: "CONFIRMED" }] }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, number: true, createdAt: true, subtotalCents: true, discountCents: true, company: { select: { tradeName: true, legalName: true } } } }),
    mlSalesView({ de, ate }),
  ]);
  const rows = [
    ...sales.map((s) => ({ id: `s${s.id}`, when: s.closedAt!, channel: "direto" as const, ref: s.code, who: s.clientName, cents: s.totalCents, href: `/admin/financeiro/venda/${s.id}` })),
    ...orders.map((o) => ({ id: `o${o.id}`, when: o.createdAt, channel: "site" as const, ref: `#${o.number}`, who: o.company?.tradeName || o.company?.legalName || "Cliente do site", cents: Math.max(0, o.subtotalCents - o.discountCents), href: `/admin/pedidos/${o.id}` })),
    ...ml.rows.filter((r) => !r.cancelled).map((r) => ({ id: `m${r.orderId}`, when: r.saleDate, channel: "ml" as const, ref: r.lines[0]?.listingTitle ?? r.lines[0]?.title ?? `Venda ${r.orderId}`, who: r.buyer ?? "Comprador ML", cents: r.product, href: `/admin/mercadolivre?aba=vendas&q=${r.orderId}` })),
  ];
  return rows.sort((a, b) => b.when.getTime() - a.when.getTime()).slice(0, 8).map((r) => ({ ...r, when: r.when.toISOString() }));
}

export async function painelData(de: string, ate: string, withVisits: boolean) {
  const prev = previousPeriod(de, ate);
  const today = spDay(new Date()), monthStart = `${today.slice(0, 8)}01`;
  const [cs, csPrev, monthly, mtd, v, vPrev, heat, rec] = await Promise.all([
    channelSales(de, ate), channelSales(prev.de, prev.ate), monthlyRevenue(12), channelSales(monthStart, today),
    withVisits ? visits(de, ate) : null, withVisits ? visits(prev.de, prev.ate) : null, withVisits ? heatmap(de, ate) : null, recent(de, ate),
  ]);
  const [y, m, d] = today.split("-").map(Number);
  return {
    period: { de, ate, prevDe: prev.de, prevAte: prev.ate },
    kpis: {
      revenue: cs.totalCents, prevRevenue: csPrev.totalCents, orders: cs.count, prevOrders: csPrev.count,
      ticket: cs.avgTicketCents, prevTicket: csPrev.avgTicketCents, buyers: cs.buyers, prevBuyers: csPrev.buyers,
      visitors: v?.visitors ?? null, prevVisitors: vPrev?.visitors ?? null, visits: v?.visits ?? null,
    },
    channels: cs.channels.map((c) => ({ key: c.key, label: c.label, cents: c.cents, count: c.count, shareBps: c.shareBps })),
    monthly: monthly.map((r) => ({ month: r.month, total: r.total, direto: r.direto, site: r.site, ml: r.ml, count: r.count })),
    month: { key: today.slice(0, 7), revenue: mtd.totalCents, day: d, days: new Date(Date.UTC(y, m, 0)).getUTCDate() },
    heatmap: heat, top: cs.topProducts.slice(0, 6).map((t) => ({ name: t.name, code: t.code, quantity: t.quantity, cents: t.totalCents })), recent: rec,
  };
}
export type PainelData = Awaited<ReturnType<typeof painelData>>;
