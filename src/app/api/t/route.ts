import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { getViewer } from "@/modules/auth/session";
import { cleanPath, deviceOf, geoOf, isBot, productSlugOf, sourceOf, spDay } from "@/modules/marketing/rules";

export const runtime = "nodejs";
const none = () => new Response(null, { status: 204 });

/** POST /api/t — registra uma página vista na loja (contador próprio, sem cookies, sem IP gravado; só estado/cidade aproximados). */
export async function POST(req: Request) {
  try {
    const ua = req.headers.get("user-agent") ?? "";
    if (isBot(ua)) return none();
    const body = (await req.json().catch(() => null)) as { p?: unknown; r?: unknown; u?: unknown; e?: unknown } | null;
    const path = cleanPath(body?.p);
    if (!path) return none();
    const v = await getViewer();
    if (v.admin) return none(); // a equipe navegando no site não conta como visita
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "0";
    const secret = process.env.APP_ENCRYPTION_KEY || process.env.CRON_SECRET || "ombrelar";
    const visitor = createHash("sha256").update(`${secret}|${spDay(new Date())}|${ip}|${ua}`).digest("hex").slice(0, 32);
    const host = (() => { try { return new URL(process.env.APP_URL || req.url).hostname; } catch { return new URL(req.url).hostname; } })();
    const entry = body?.e === 1 || body?.e === true;
    // só a primeira página da visita define a origem; as demais são navegação interna
    const { source, refHost } = entry ? sourceOf(typeof body?.r === "string" ? body.r : null, typeof body?.u === "string" ? body.u : null, host) : { source: "interno", refHost: null };
    const slug = productSlugOf(path);
    const productId = slug ? (await db.product.findFirst({ where: { slug }, select: { id: true } }))?.id ?? null : null;
    await db.pageView.create({ data: { path, productId, visitor, entry: entry && source !== "interno", source, refHost, device: deviceOf(ua), ...geoOf(req.headers) } });
  } catch {
    // contador nunca pode atrapalhar a navegação
  }
  return none();
}
