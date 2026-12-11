import sharp from "sharp";
import { db } from "@/lib/db";
import { AppError, toErrorResponse } from "@/lib/errors";
import { absUrl } from "@/lib/seo";
import { requireAdmin } from "@/modules/auth/session";
import { readImageBytes } from "@/modules/integrations/storage";
import { waFileName } from "@/modules/products/whatsapp-rules";

export const runtime = "nodejs";
export const maxDuration = 30;

const S = 1080;
let logo: Buffer | null | undefined;
async function brandLogo() {
  if (logo !== undefined) return logo;
  try {
    const r = await fetch(absUrl("/marca/logo-ombrelar.svg"));
    logo = r.ok ? await sharp(Buffer.from(await r.arrayBuffer()), { density: 300 }).resize({ width: 300 }).png().toBuffer() : null;
  } catch { logo = null; }
  return logo;
}

/** GET /api/admin/whatsapp/imagem/<produto>?foto=0 — foto 1080×1080 com a marca, pronta para o catálogo do WhatsApp. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin("PRODUCTS");
    const { id } = await params;
    const n = Math.max(0, Math.min(9, Number(new URL(req.url).searchParams.get("foto") ?? 0) || 0));
    const p = await db.product.findUnique({ where: { id }, select: { name: true, code: true, images: { orderBy: { position: "asc" }, select: { url: true, storageKey: true } } } });
    const img = p?.images[n];
    if (!p || !img) throw new AppError("NOT_FOUND", "Produto sem esta foto.", 404);
    const src = await readImageBytes(img.storageKey, img.url);
    const photo = await sharp(src).rotate().flatten({ background: "#ffffff" }).resize({ width: 980, height: 880, fit: "inside", withoutEnlargement: false }).png().toBuffer();
    const meta = await sharp(photo).metadata();
    const pw = meta.width ?? 980, ph = meta.height ?? 880;
    const layers: Parameters<ReturnType<typeof sharp>["composite"]>[0] = [{ input: photo, left: Math.round((S - pw) / 2), top: Math.round(30 + (880 - ph) / 2) }];
    const l = await brandLogo();
    if (l) { const lm = await sharp(l).metadata(); layers.push({ input: l, left: Math.round((S - (lm.width ?? 300)) / 2), top: 1080 - 14 - 34 - (lm.height ?? 46) }); }
    layers.push({ input: { create: { width: S, height: 14, channels: 3, background: "#FF6B2B" } }, left: 0, top: S - 14 });
    const out = await sharp({ create: { width: S, height: S, channels: 3, background: "#ffffff" } }).composite(layers).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    const name = waFileName(p.code, p.name, n);
    const inline = new URL(req.url).searchParams.has("ver");
    return new Response(new Uint8Array(out), { headers: { "Content-Type": "image/jpeg", "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`, "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    return toErrorResponse(e);
  }
}
