import { NextResponse, type NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { requireAdmin } from "@/modules/auth/session";
import { AppError } from "@/lib/errors";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/app-url";
import { getSiteSettings } from "@/modules/companies/site-settings";
import { formatPhone } from "@/modules/clients/rules";
import { buildCatalogPdf } from "@/modules/catalog/catalog-pdf";
import { catalogItems, type CatalogPrices } from "@/modules/catalog/catalog-data";

export const runtime = "nodejs";
export const maxDuration = 60;

const pub = (f: string) => readFile(path.join(process.cwd(), "public", f)).then((b) => new Uint8Array(b)).catch(() => null);

/**
 * "Gerar catálogo": PDF com a marca, a partir do cadastro. Preços:
 * - Comercial: só a tabela de venda dele (ou sem preço);
 * - ADM: qualquer tabela de venda, o preço do site ou sem preço.
 */
export async function GET(req: NextRequest) {
  try {
    const { user, admin } = await requireAdmin("ORDERS");
    const q = req.nextUrl.searchParams;
    const isAdm = admin.level === "ADM";
    const want = q.get("precos") ?? "tabela";
    let prices: CatalogPrices = { mode: "none" };
    if (want === "site") { if (!isAdm) throw new AppError("FORBIDDEN", "Somente o ADM pode gerar com o preço do site.", 403); prices = { mode: "site" }; }
    else if (want === "tabela") {
      const id = isAdm ? q.get("tabela") : admin.salesTableId;
      if (id) prices = { mode: "table", salesTableId: id };
      else if (!isAdm) prices = { mode: "none" };
      else throw new AppError("VALIDATION", "Escolha a tabela de venda.", 422);
    }
    const table = prices.mode === "table" ? await db.salesTable.findUnique({ where: { id: prices.salesTableId }, select: { name: true } }) : null;
    if (prices.mode === "table" && !table) throw new AppError("NOT_FOUND", "Tabela de venda não encontrada.", 404);

    const consumer = q.get("publico") === "consumidor";
    const cats = q.getAll("cat").filter((c) => /^[a-z0-9-]{1,60}$/.test(c));
    const items = await catalogItems({ prices, categories: cats });
    if (!items.length) throw new AppError("VALIDATION", prices.mode === "table" ? "Nenhum produto com valor na tabela de venda." : "Nenhum produto ativo nas categorias escolhidas.", 422);

    const s = await getSiteSettings();
    const origin = req.nextUrl.origin, cookie = req.headers.get("cookie") ?? "";
    const get = async (url: string) => {
      // arquivos da própria pasta pública: lê direto do disco
      if (/^\/[\w./-]+\.(jpe?g|png|webp|avif|svg)$/i.test(url) && !url.includes("..")) { const local = await pub(url.slice(1)); if (local) return local; }
      const abs = new URL(url, origin);
      const res = await fetch(abs, { headers: abs.origin === origin ? { cookie } : {}, signal: AbortSignal.timeout(8000) }).catch(() => null);
      return res?.ok ? new Uint8Array(await res.arrayBuffer()) : null;
    };
    const svg = (await pub("marca/logo-ombrelar-negativo.svg")) ?? (await get("/marca/logo-ombrelar-negativo.svg"));
    const logoNegPng = svg ? new Uint8Array(await sharp(Buffer.from(svg), { density: 300 }).resize({ height: 200 }).png().toBuffer().catch(() => Buffer.alloc(0))) : null;
    const sym = await pub("marca/simbolo-ombrelar.svg");
    const symbolPng = sym ? new Uint8Array(await sharp(Buffer.from(sym), { density: 300 }).resize({ width: 900 }).png().toBuffer().catch(() => Buffer.alloc(0))) : null;
    const [fontRegular, fontBold, me] = await Promise.all([pub("fonts/mona-sans-regular.ttf"), pub("fonts/mona-sans-semibold.ttf"), db.user.findUnique({ where: { id: user.id }, select: { name: true, phone: true } })]);
    const year = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", year: "numeric" }).format(new Date());
    const seller = !isAdm && me ? { name: me.name, phone: me.phone ? formatPhone(me.phone) : null } : null;

    const pdf = await buildCatalogPdf(items, {
      brand: s.brandName, title: "Catálogo de produtos",
      edition: consumer ? `Ombrelones, guarda-sóis e acessórios · ${year}` : `Linha completa para revenda · ${year}`,
      priceNote: prices.mode === "table" ? "por unidade, IPI incluso" : prices.mode === "site" ? "por unidade" : null,
      generatedAt: new Date(), logoNegPng: logoNegPng?.length ? logoNegPng : null, symbolPng: symbolPng?.length ? symbolPng : null, fontRegular, fontBold, seller,
      contacts: { phone: s.phone ? formatPhone(s.phone) : null, whatsapp: s.whatsapp ? formatPhone(s.whatsapp) : null, email: s.email, instagram: s.instagram, site: appUrl().replace(/\/$/, ""), address: s.address },
      fetchImage: get,
    });
    await db.auditLog.create({ data: { actorId: user.id, action: "catalog.pdf", entity: "Catalog", entityId: prices.mode === "table" ? prices.salesTableId : prices.mode, after: { products: items.length, publico: consumer ? "consumidor" : "lojas" } } });
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    return new NextResponse(Buffer.from(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `${q.get("ver") ? "inline" : "attachment"}; filename="catalogo-${s.brandName.toLowerCase()}-${day}.pdf"`, "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Não foi possível gerar o catálogo." }, { status: 500 });
  }
}
