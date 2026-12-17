import sharp from "sharp";
import { route } from "@/lib/route";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/app-url";
import { requireAdmin } from "@/modules/auth/session";
import { getStockDisplay } from "@/modules/inventory/movements";
import { listStock, type StockFilters } from "@/modules/inventory/admin-queries";
import { buildStockPdf } from "@/modules/inventory/stock-pdf";
import { compareNatural } from "@/modules/pricing/table";
import { getSiteSettings } from "@/modules/companies/site-settings";

export const runtime = "nodejs";
export const maxDuration = 60;

/** GET /api/admin/stock/pdf?<filtros> → relatório em PDF dos itens com saldo físico (logo, cores, totais). */
export const GET = route(async (req) => {
  const { user } = await requireAdmin("STOCK");
  const url = new URL(req.url);
  const f = Object.fromEntries(url.searchParams) as StockFilters;
  const all = await listStock({ q: f.q, categoria: f.categoria }, await getStockDisplay());
  // "em estoque atualmente": saldo físico maior que zero (sob encomenda não tem estoque)
  const rows = all.filter((r) => !r.madeToOrder && r.onHand > 0)
    .sort((a, b) => compareNatural(`${a.productName} ${a.variantName ?? ""}`, `${b.productName} ${b.variantName ?? ""}`));
  const [s, cat] = await Promise.all([getSiteSettings(), f.categoria ? db.category.findUnique({ where: { id: f.categoria }, select: { name: true } }) : null]);
  const origin = url.origin, cookie = req.headers.get("cookie") ?? "";
  const get = async (u: string) => {
    const abs = new URL(u, origin);
    const res = await fetch(abs, { headers: abs.origin === origin ? { cookie } : {}, signal: AbortSignal.timeout(8000) }).catch(() => null);
    return res?.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  };
  const svg = await get("/marca/logo-ombrelar-negativo.svg");
  const logo = svg ? await sharp(Buffer.from(svg), { density: 300 }).resize({ height: 140 }).png().toBuffer().catch(() => null) : null;
  const pdf = await buildStockPdf(rows.map((r) => ({
    sku: r.sku, code: r.code, name: r.productName, variant: r.variantName, image: r.image, onHand: r.onHand, reserved: r.reserved, available: r.available, minQty: r.minQty,
    unitCostCents: r.unitCostCents, estimate: r.avgIsEstimate && r.unitCostCents != null, valueCents: r.valueCents,
  })), {
    brand: s.brandName, generatedAt: new Date(), logoPng: logo ? new Uint8Array(logo) : null, site: appUrl(), fetchImage: get,
    subtitle: [cat?.name ? `Categoria: ${cat.name}` : null, f.q ? `Busca: "${f.q}"` : null].filter(Boolean).join(" · ") || "Todos os itens com saldo físico",
  });
  await db.auditLog.create({ data: { actorId: user.id, action: "stock.pdf", entity: "Stock", entityId: "pdf", after: { items: rows.length } } });
  const date = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="estoque-${date}.pdf"`, "Cache-Control": "no-store" } });
});
