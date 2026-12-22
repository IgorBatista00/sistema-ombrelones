import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { quoteWhere, type SalesScope } from "@/modules/admin-users/scope";
import { abc, abcSummary, clientKey, itemNet, median, placeOf } from "./analytics-rules";

/**
 * Dashboard de vendas dos orçamentos. "Venda" = orçamento APROVADO (venda não cancelada), na data de fechamento
 * (ou na emissão, para os antigos sem data de fechamento). Comercial: só os dele; custo/margem só para quem pode ver.
 */
export type AnalyticsFilter = { from: Date | null; to: Date | null; seller: string | null; category: string | null };

const DAY = 86_400_000;
const inRange = (d: Date, f: AnalyticsFilter) => (!f.from || d >= f.from) && (!f.to || d < f.to);
const snap = (j: unknown) => (j && typeof j === "object" ? (j as Record<string, string>) : {});
const monthKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(d);

function group<T, K extends string>(rows: T[], key: (r: T) => K | null) {
  const m = new Map<K, T[]>();
  for (const r of rows) { const k = key(r); if (k == null) continue; const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); }
  return m;
}

export async function quotesAnalytics(scope: SalesScope, f: AnalyticsFilter, showCost: boolean) {
  const base: Prisma.QuoteWhereInput[] = [quoteWhere(scope)];
  if (f.seller) base.push({ seller: { equals: f.seller, mode: "insensitive" } });
  if (f.category) base.push(f.category === "sem" ? { category: null } : { category: f.category });
  const notCancelled: Prisma.QuoteWhereInput = { OR: [{ sale: null }, { sale: { status: "ATIVA" } }] };

  // todas as vendas (histórico completo, leve) — para clientes novos, recorrência e clientes para reativar
  const [allWon, sellersRaw] = await Promise.all([
    db.quote.findMany({
      where: { AND: [...base, { status: "APROVADO" }, notCancelled] },
      select: {
        id: true, code: true, issuedAt: true, closedAt: true, totalCents: true, freightCents: true, freightTerm: true, extraDiscountCents: true, subtotalCents: true, discountCents: true,
        paymentTerms: true, category: true, seller: true, clientId: true, clientSnapshot: true, costCents: true,
        client: { select: { name: true, tradeName: true, cnpj: true, city: true, state: true } },
      },
    }),
    scope ? Promise.resolve([] as { seller: string | null }[]) : db.quote.findMany({ where: { seller: { not: null } }, distinct: ["seller"], select: { seller: true } }),
  ]);
  const when = (q: { closedAt: Date | null; issuedAt: Date }) => q.closedAt ?? q.issuedAt;
  const won = allWon.filter((q) => inRange(when(q), f));
  const wonIds = won.map((q) => q.id);

  // itens das vendas do período; propostas emitidas no período (funil/conversão); pipeline aberto hoje
  const [items, issued, open] = await Promise.all([
    wonIds.length ? db.quoteItem.findMany({ where: { quoteId: { in: wonIds } }, select: { quoteId: true, variantId: true, code: true, name: true, quantity: true, unitPriceCents: true, unitDiscountCents: true, totalCents: true, unitCostCents: true } }) : [],
    db.quote.findMany({
      where: { AND: [...base, { status: { not: "RASCUNHO" } }, ...(f.from || f.to ? [{ OR: [{ closedAt: { gte: f.from ?? undefined, lt: f.to ?? undefined } }, { closedAt: null, issuedAt: { gte: f.from ?? undefined, lt: f.to ?? undefined } }] }] : [])] },
      select: { status: true, totalCents: true, seller: true, lostReason: true, sale: { select: { status: true } } },
    }),
    db.quote.aggregate({ where: { AND: [...base, { status: { in: ["EMITIDO", "ENVIADO"] } }] }, _sum: { totalCents: true }, _count: true }),
  ]);
  const variants = await db.productVariant.findMany({
    where: { id: { in: [...new Set(items.map((i) => i.variantId).filter(Boolean) as string[])] } },
    select: { id: true, sku: true, name: true, product: { select: { name: true, code: true, category: { select: { name: true } }, images: { take: 1, orderBy: { position: "asc" }, select: { url: true } } } } },
  });
  const vmap = new Map(variants.map((v) => [v.id, v]));

  // ------------------------------------------------------------- KPIs
  const revenue = won.reduce((s, q) => s + q.totalCents, 0);
  const freight = won.reduce((s, q) => s + (q.freightTerm === "CIF" ? q.freightCents : 0), 0);
  const goods = revenue - freight;
  const units = items.reduce((s, i) => s + i.quantity, 0);
  const gross = won.reduce((s, q) => s + q.subtotalCents, 0), disc = won.reduce((s, q) => s + q.discountCents, 0);
  const days = won.filter((q) => q.closedAt).map((q) => Math.max(0, Math.round((q.closedAt!.getTime() - q.issuedAt.getTime()) / DAY)));
  const approved = issued.filter((q) => q.status === "APROVADO" && q.sale?.status !== "CANCELADA");
  const lost = issued.filter((q) => q.status === "RECUSADO" || q.status === "EXPIRADO");
  const withCost = won.filter((q) => q.costCents != null);
  const costSum = withCost.reduce((s, q) => s + (q.costCents ?? 0), 0);
  const goodsWithCost = withCost.reduce((s, q) => s + q.totalCents - (q.freightTerm === "CIF" ? q.freightCents : 0), 0);

  // ------------------------------------------------------------- clientes
  const keyOf = (q: (typeof allWon)[number]) => { const c = snap(q.clientSnapshot); return clientKey({ clientId: q.clientId, doc: q.client?.cnpj ?? (c.cnpj || c.cpf || null), name: q.client?.tradeName || q.client?.name || c.name || "Sem nome" }); };
  const firstBuy = new Map<string, Date>(), lastBuy = new Map<string, Date>();
  for (const q of allWon) {
    const k = keyOf(q), d = when(q);
    if (!firstBuy.has(k) || d < firstBuy.get(k)!) firstBuy.set(k, d);
    if (!lastBuy.has(k) || d > lastBuy.get(k)!) lastBuy.set(k, d);
  }
  const byClient = group(won, keyOf);
  const clientRows = [...byClient.entries()].map(([k, qs]) => {
    const q0 = qs[0], c = snap(q0.clientSnapshot), place = placeOf(q0.client, c.city);
    const total = qs.reduce((s, q) => s + q.totalCents, 0);
    return { key: k, name: q0.client?.tradeName || q0.client?.name || c.name || "Sem nome", city: place.city, uf: place.uf, orders: qs.length, total, avg: Math.round(total / qs.length),
      last: qs.reduce((d, q) => (when(q) > d ? when(q) : d), when(q0)), isNew: !!f.from && (firstBuy.get(k) ?? new Date(0)) >= f.from };
  });
  const clientAbc = abc(clientRows, (r) => r.total);
  const newClients = clientRows.filter((r) => r.isNew).length;
  const repeat = clientRows.filter((r) => r.orders > 1).length;

  // clientes que já compraram bem (curva A no histórico) e estão há mais de 90 dias sem comprar
  const histTotals = [...group(allWon, keyOf).entries()].map(([k, qs]) => ({ k, total: qs.reduce((s, q) => s + q.totalCents, 0), orders: qs.length, name: (() => { const q0 = qs[0]; return q0.client?.tradeName || q0.client?.name || snap(q0.clientSnapshot).name || "Sem nome"; })() }));
  const histA = new Set(abc(histTotals, (r) => r.total).filter((x) => x.cls === "A").map((x) => x.row.k));
  const now = Date.now();
  const reactivate = histTotals.filter((r) => histA.has(r.k) && now - (lastBuy.get(r.k)?.getTime() ?? now) > 90 * DAY)
    .map((r) => ({ name: r.name, total: r.total, orders: r.orders, last: lastBuy.get(r.k)!, days: Math.round((now - lastBuy.get(r.k)!.getTime()) / DAY) }))
    .sort((a, b) => b.total - a.total).slice(0, 15);

  // ------------------------------------------------------------- produtos (receita líquida do desconto geral)
  const qById = new Map(won.map((q) => [q.id, q]));
  const netItems = [...group(items, (i) => i.quoteId).entries()].flatMap(([qid, its]) => { const nets = itemNet(its, qById.get(qid)?.extraDiscountCents ?? 0); return its.map((i, n) => ({ ...i, net: nets[n] })); });
  const byProduct = group(netItems, (i) => (i.variantId ? `v:${i.variantId}` : `n:${(i.code || i.name).trim().toUpperCase()}`));
  const productRows = [...byProduct.entries()].map(([k, its]) => {
    const v = its[0].variantId ? vmap.get(its[0].variantId) : undefined;
    const qty = its.reduce((s, i) => s + i.quantity, 0), total = its.reduce((s, i) => s + i.net, 0);
    const units = its.map((i) => Math.max(0, i.unitPriceCents - i.unitDiscountCents));
    const cost = its.every((i) => i.unitCostCents != null) ? its.reduce((s, i) => s + i.quantity * (i.unitCostCents ?? 0), 0) : null;
    return {
      key: k, name: v ? v.product.name + (v.name && v.name !== v.product.name ? ` · ${v.name}` : "") : its[0].name, code: v?.sku || its[0].code || "", category: v?.product.category.name ?? "Fora do cadastro",
      image: v?.product.images[0]?.url ?? null, qty, total, avg: qty ? Math.round(total / qty) : 0, min: Math.min(...units), max: Math.max(...units),
      orders: new Set(its.map((i) => i.quoteId)).size, marginPct: showCost && cost != null && total > 0 ? ((total - cost) / total) * 100 : null,
    };
  });
  const productAbc = abc(productRows, (r) => r.total);
  const byCategory = [...group(productRows, (r) => r.category).entries()].map(([label, rs]) => ({ label, value: rs.reduce((s, r) => s + r.total, 0), sub: `${rs.reduce((s, r) => s + r.qty, 0)} unid.` })).sort((a, b) => b.value - a.value);

  // ------------------------------------------------------------- lugares
  const placeRows = won.map((q) => ({ q, ...placeOf(q.client, snap(q.clientSnapshot).city), k: keyOf(q) }));
  const agg = (rows: typeof placeRows) => ({ value: rows.reduce((s, r) => s + r.q.totalCents, 0), orders: rows.length, clients: new Set(rows.map((r) => r.k)).size });
  const states = [...group(placeRows, (r) => r.uf ?? "Sem UF").entries()].map(([label, rs]) => ({ label, ...agg(rs) })).sort((a, b) => b.value - a.value);
  const cities = [...group(placeRows, (r) => (r.city ? `${r.city}${r.uf ? `/${r.uf}` : ""}` : null)).entries()].map(([label, rs]) => ({ label, ...agg(rs) })).sort((a, b) => b.value - a.value);
  const noPlace = placeRows.filter((r) => !r.city).length;

  // ------------------------------------------------------------- vendedores, pagamento, categoria do pedido, perdas, meses
  const sellerOf = (q: { seller: string | null }) => q.seller?.trim() || "Sem vendedor";
  const sellers = scope ? [] : [...group(won, sellerOf).entries()].map(([label, qs]) => {
    const iss = issued.filter((q) => sellerOf(q) === label), dec = iss.filter((q) => ["APROVADO", "RECUSADO", "EXPIRADO"].includes(q.status));
    const total = qs.reduce((s, q) => s + q.totalCents, 0);
    return { label, total, orders: qs.length, avg: Math.round(total / qs.length), conversion: dec.length ? (iss.filter((q) => q.status === "APROVADO").length / dec.length) * 100 : null };
  }).sort((a, b) => b.total - a.total);
  const count = <T,>(rows: T[], key: (r: T) => string, val: (r: T) => number) => [...group(rows, key).entries()].map(([label, rs]) => ({ label, value: rs.reduce((s, r) => s + val(r), 0), orders: rs.length })).sort((a, b) => b.value - a.value);
  const payments = count(won, (q) => q.paymentTerms?.trim() || "Não informado", (q) => q.totalCents);
  const orderCategories = count(won, (q) => q.category || "Sem categoria", (q) => q.totalCents);
  const lostReasons = count(lost, (q) => q.lostReason?.trim() || "Sem motivo informado", () => 1);
  // meses do período, inclusive os sem venda (zerados)
  const byMonth = group(won, (q) => monthKey(when(q)));
  const keys = [...byMonth.keys()].sort();
  const start = f.from ? monthKey(f.from) : keys[0], end = f.to ? monthKey(new Date(f.to.getTime() - 1)) : keys.at(-1);
  const months: { key: string; value: number; orders: number }[] = [];
  if (start && end) for (let [y, m] = start.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= end && months.length < 120; m === 12 ? (y++, m = 1) : m++) {
    const k = `${y}-${String(m).padStart(2, "0")}`, qs = byMonth.get(k) ?? [];
    months.push({ key: k, value: qs.reduce((s, q) => s + q.totalCents, 0), orders: qs.length });
  }

  const decided = approved.length + lost.length;
  return {
    kpis: {
      revenue, goods, freight, orders: won.length, avgTicket: won.length ? Math.round(revenue / won.length) : 0, medianTicket: median(won.map((q) => q.totalCents)),
      units, itemsPerOrder: won.length ? units / won.length : 0, discountPct: gross ? (disc / gross) * 100 : 0,
      conversion: decided ? (approved.length / decided) * 100 : null, decided, lostValue: lost.reduce((s, q) => s + q.totalCents, 0), lostCount: lost.length,
      daysToClose: days.length ? days.reduce((a, b) => a + b, 0) / days.length : null,
      openValue: open._sum.totalCents ?? 0, openCount: open._count,
      clients: clientRows.length, newClients, repeat,
      marginPct: showCost && goodsWithCost > 0 ? ((goodsWithCost - costSum) / goodsWithCost) * 100 : null, marginCoverage: won.length ? withCost.length / won.length : 0,
    },
    months, products: productAbc, productSummary: abcSummary(productAbc), byCategory,
    clients: clientAbc, clientSummary: abcSummary(clientAbc), reactivate,
    states, cities, noPlace, sellers, payments, orderCategories, lostReasons,
    sellerOptions: sellersRaw.map((s) => s.seller!).filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR")),
  };
}
export type QuotesAnalytics = Awaited<ReturnType<typeof quotesAnalytics>>;
