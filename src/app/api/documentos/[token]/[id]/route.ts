import { AppError, toErrorResponse } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { publicDispatch } from "@/modules/finance/dispatch";
import { openDocument } from "@/modules/integrations/storage/private";

/** GET — o cliente baixa um documento do link que recebeu (só os documentos daquele envio, enquanto o link vale). */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  try {
    await rateLimit(`docs-public:${await clientIp()}`, 120, 600);
    const { token, id } = await params;
    const p = await publicDispatch(token);
    const d = p?.docs.find((x) => x.id === id);
    if (!d) throw new AppError("NOT_FOUND", "Documento não encontrado ou link expirado.", 404);
    const body = await openDocument(d.storageKey);
    const inline = d.mimeType === "application/pdf" && new URL(req.url).searchParams.get("baixar") !== "1";
    return new Response(body instanceof Buffer ? new Uint8Array(body) : (body as ReadableStream<Uint8Array>), {
      headers: {
        "Content-Type": d.mimeType, "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.fileName)}`,
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
      },
    });
  } catch (e) {
    return toErrorResponse(e);
  }
}
