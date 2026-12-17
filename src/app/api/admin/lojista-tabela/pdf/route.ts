import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import sharp from "sharp";
import { requireAdmin } from "@/modules/auth/session";
import { AppError } from "@/lib/errors";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/app-url";
import { getSiteSettings } from "@/modules/companies/site-settings";
import { buildLojistaPdf } from "@/modules/pricing/lojista-pdf";
import { formatPhone } from "@/modules/clients/rules";

export const runtime = "nodejs";
export const maxDuration = 60;

const body = z.object({
  title: z.string().trim().max(80).optional(),
  items: z.array(z.object({ id: z.string().min(1).max(40), priceCents: z.number().int().positive().max(1_000_000_000) })).min(1, "Nenhum item com preço de venda.").max(1000),
});

/** "Gerar tabela" da aba Lojista Tabela: nome, código, foto, descrição e o valor de venda simulado, com a marca e os contatos. */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireAdmin("PRODUCTS");
    const p = body.safeParse(await req.json().catch(() => null));
    if (!p.success) throw new AppError("VALIDATION", p.error.issues[0]?.message ?? "Dados inválidos.", 422);
    const ids = p.data.items.map((i) => i.id);
    // nomes, códigos, fotos e descrições vêm do cadastro (o navegador manda só os itens e os preços)
    const variants = await db.productVariant.findMany({
      where: { id: { in: ids }, product: { deletedAt: null } },
      select: { id: true, sku: true, name: true, product: { select: { code: true, name: true, description: true, images: { orderBy: { position: "asc" }, select: { url: true, variantId: true }, take: 8 }, _count: { select: { variants: true } } } } },
    });
    const byId = new Map(variants.map((v) => [v.id, v]));
    const rows = p.data.items.flatMap((i) => {
      const v = byId.get(i.id); if (!v) return [];
      return [{ code: v.product.code || v.sku, name: v.product.name, variant: v.product._count.variants > 1 ? v.name : null, description: v.product.description,
        image: v.product.images.find((im) => im.variantId === v.id)?.url ?? v.product.images[0]?.url ?? null, priceCents: i.priceCents }];
    });
    const s = await getSiteSettings();
    const origin = req.nextUrl.origin, cookie = req.headers.get("cookie") ?? "";
    const get = async (url: string) => {
      const abs = new URL(url, origin);
      const res = await fetch(abs, { headers: abs.origin === origin ? { cookie } : {}, signal: AbortSignal.timeout(8000) }).catch(() => null);
      return res?.ok ? new Uint8Array(await res.arrayBuffer()) : null;
    };
    const svg = await get("/marca/logo-ombrelar-negativo.svg");
    const logoPng = svg ? new Uint8Array(await sharp(Buffer.from(svg), { density: 300 }).resize({ height: 160 }).png().toBuffer().catch(() => Buffer.alloc(0))) : null;
    const site = appUrl().replace(/\/$/, "");
    const pdf = await buildLojistaPdf(rows, {
      brand: s.brandName, title: p.data.title || "Tabela de preços", generatedAt: new Date(), logoPng: logoPng?.length ? logoPng : null,
      contacts: { phone: s.phone ? formatPhone(s.phone) : null, whatsapp: s.whatsapp ? formatPhone(s.whatsapp) : null, email: s.email, instagram: s.instagram, site, address: s.address },
      note: "Valores por unidade. Consulte disponibilidade e condições de pagamento com o nosso comercial.",
      fetchImage: get,
    });
    await db.auditLog.create({ data: { actorId: user.id, action: "lojista-table.pdf", entity: "PriceTable", entityId: "lojista", after: { products: rows.length } } });
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    return new NextResponse(Buffer.from(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="tabela-${s.brandName.toLowerCase()}-${day}.pdf"`, "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Não foi possível gerar o PDF." }, { status: 500 });
  }
}
