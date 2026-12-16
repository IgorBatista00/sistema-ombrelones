import "server-only";
import { db } from "@/lib/db";
import { delta, mkRange, placeLabel, UF_NAME, type MkPeriod } from "./rules";

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);

async function totals(from: Date, to: Date) {
  const [r] = await db.$queryRaw<Row[]>`SELECT count(*) AS views, count(DISTINCT visitor) AS visitors FROM "PageView" WHERE "createdAt" >= ${from} AND "createdAt" < ${to}`;
  const [signups, orders] = await Promise.all([
    db.company.count({ where: { createdAt: { gte: from, lt: to } } }),
    db.order.count({ where: { createdAt: { gte: from, lt: to }, canceledAt: null } }),
  ]);
  return { views: n(r?.views), visitors: n(r?.visitors), signups, orders };
}

const FIXED: Record<string, string> = { "/": "Página inicial", "/produtos": "Todos os produtos", "/cadastro": "Cadastro", "/entrar": "Entrar", "/carrinho": "Carrinho", "/verificar-email": "Confirmação de e-mail" };

export async function marketingDashboard(period: MkPeriod, now = new Date()) {
  const { from, to, prevFrom, prevTo } = mkRange(period, now);
  const [cur, prev, daily, sources, pages, prods, devices, first] = await Promise.all([
    totals(from, to),
    totals(prevFrom, prevTo),
    db.$queryRaw<Row[]>`SELECT to_char(("createdAt" - interval '3 hours'), ${period === "hoje" ? "HH24" : "YYYY-MM-DD"}) AS k, count(*) AS views, count(DISTINCT visitor) AS visitors
      FROM "PageView" WHERE "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1 ORDER BY 1`,
    db.$queryRaw<Row[]>`SELECT source, count(DISTINCT visitor) AS visitors FROM "PageView" WHERE entry AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1 ORDER BY 2 DESC`,
    db.$queryRaw<Row[]>`SELECT path, count(*) AS views, count(DISTINCT visitor) AS visitors FROM "PageView" WHERE "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    db.$queryRaw<Row[]>`SELECT "productId" AS id, count(*) AS views, count(DISTINCT visitor) AS visitors FROM "PageView" WHERE "productId" IS NOT NULL AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    db.$queryRaw<Row[]>`SELECT device, count(DISTINCT visitor) AS visitors FROM "PageView" WHERE "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1 ORDER BY 2 DESC`,
    db.pageView.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);
  const geo = await geoBlocks(from, to);

  const prodIds = prods.map((p) => String(p.id));
  const slugs = pages.map((p) => /^\/(categorias|produtos)\/([^/]+)$/.exec(String(p.path))).filter(Boolean).map((m) => m![2]);
  const [products, cats, prodsBySlug] = await Promise.all([
    db.product.findMany({ where: { id: { in: prodIds } }, select: { id: true, name: true, code: true, slug: true } }),
    db.category.findMany({ where: { slug: { in: slugs } }, select: { slug: true, name: true } }),
    db.product.findMany({ where: { slug: { in: slugs } }, select: { slug: true, name: true } }),
  ]);
  const label = (path: string) => {
    if (FIXED[path]) return FIXED[path];
    const m = /^\/(categorias|produtos)\/([^/]+)$/.exec(path);
    if (m?.[1] === "categorias") return `Categoria: ${cats.find((c) => c.slug === m[2])?.name ?? m[2]}`;
    if (m?.[1] === "produtos") return `Produto: ${prodsBySlug.find((p) => p.slug === m[2])?.name ?? m[2]}`;
    const inst = /^\/institucional\/([^/]+)$/.exec(path);
    if (inst) return `Página: ${inst[1].replace(/-/g, " ")}`;
    return path;
  };

  const kpi = (k: keyof typeof cur) => ({ value: cur[k], prev: prev[k], delta: delta(cur[k], prev[k]) });
  const rate = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
  return {
    period, from, to, prevFrom, prevTo,
    since: first?.createdAt ?? null,
    kpis: {
      visitors: kpi("visitors"),
      views: kpi("views"),
      perVisitor: { value: cur.visitors ? Math.round((cur.views / cur.visitors) * 10) / 10 : 0, prev: prev.visitors ? Math.round((prev.views / prev.visitors) * 10) / 10 : 0, delta: null as number | null },
      signups: kpi("signups"),
      orders: kpi("orders"),
      signupRate: { value: rate(cur.signups, cur.visitors), prev: rate(prev.signups, prev.visitors) },
    },
    daily: daily.map((d) => ({ key: String(d.k), views: n(d.views), visitors: n(d.visitors) })),
    sources: sources.map((s) => ({ name: String(s.source), visitors: n(s.visitors) })),
    pages: pages.map((p) => ({ path: String(p.path), label: label(String(p.path)), views: n(p.views), visitors: n(p.visitors) })),
    products: prods.map((p) => { const x = products.find((y) => y.id === String(p.id)); return { id: String(p.id), name: x?.name ?? "(produto removido)", code: x?.code ?? null, slug: x?.slug ?? null, views: n(p.views), visitors: n(p.visitors) }; }),
    devices: devices.map((d) => ({ name: String(d.device), visitors: n(d.visitors) })),
    ...geo,
  };
}

/**
 * De onde são: visitantes (localização aproximada pela internet, só a partir de quando passou a ser registrada)
 * e clientes cadastrados (endereço do CNPJ).
 */
async function geoBlocks(from: Date, to: Date) {
  const [vStates, vCities, geoFirst, cStates, cCities] = await Promise.all([
    db.$queryRaw<Row[]>`SELECT country, region, count(DISTINCT visitor) AS visitors FROM "PageView"
      WHERE "createdAt" >= ${from} AND "createdAt" < ${to} AND country IS NOT NULL GROUP BY 1, 2 ORDER BY 3 DESC`,
    db.$queryRaw<Row[]>`SELECT city, region, count(DISTINCT visitor) AS visitors FROM "PageView"
      WHERE "createdAt" >= ${from} AND "createdAt" < ${to} AND country = 'BR' AND city IS NOT NULL GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 10`,
    db.pageView.findFirst({ where: { country: { not: null } }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    // um endereço por empresa: o cadastral (do CNPJ) ou, sem ele, o principal
    db.$queryRaw<Row[]>`SELECT state, count(*) AS total, count(*) FILTER (WHERE created >= ${from} AND created < ${to}) AS novos FROM (
        SELECT DISTINCT ON (c.id) upper(a.state) AS state, c."createdAt" AS created FROM "Company" c JOIN "Address" a ON a."companyId" = c.id
        WHERE c.status <> 'BLOCKED' ORDER BY c.id, (a.label = 'Endereço cadastral') DESC NULLS LAST, a."isDefault" DESC, a."createdAt" ASC
      ) x GROUP BY 1 ORDER BY 2 DESC`,
    db.$queryRaw<Row[]>`SELECT city, state, count(*) AS total FROM (
        SELECT DISTINCT ON (c.id) a.city, upper(a.state) AS state FROM "Company" c JOIN "Address" a ON a."companyId" = c.id
        WHERE c.status <> 'BLOCKED' ORDER BY c.id, (a.label = 'Endereço cadastral') DESC NULLS LAST, a."isDefault" DESC, a."createdAt" ASC
      ) x GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 10`,
  ]);
  // agrupa por rótulo (ex.: vários países estrangeiros com o mesmo nome não se repetem)
  const byPlace = new Map<string, number>();
  for (const r of vStates) { const k = placeLabel(r.country as string | null, r.region as string | null); byPlace.set(k, (byPlace.get(k) ?? 0) + n(r.visitors)); }
  return {
    geoSince: geoFirst?.createdAt ?? null,
    visitorStates: [...byPlace].map(([name, visitors]) => ({ name, visitors })).sort((a, b) => b.visitors - a.visitors),
    visitorCities: vCities.map((r) => ({ name: `${String(r.city)}${r.region ? ` – ${String(r.region)}` : ""}`, visitors: n(r.visitors) })),
    customerStates: cStates.map((r) => ({ uf: String(r.state ?? ""), name: UF_NAME[String(r.state)] ?? (String(r.state || "") || "Não informado"), total: n(r.total), novos: n(r.novos) })),
    customerCities: cCities.map((r) => ({ name: `${String(r.city)} – ${String(r.state)}`, total: n(r.total) })),
  };
}
