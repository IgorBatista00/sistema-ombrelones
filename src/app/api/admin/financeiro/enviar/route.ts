import { revalidatePath } from "next/cache";
import { route } from "@/lib/route";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { requireAdmin } from "@/modules/auth/session";
import { sendSaleDocs } from "@/modules/finance/dispatch";

/** POST { saleId } — envia a NF e os boletos ao cliente (e-mail + link do WhatsApp). */
export const POST = route(async (req) => {
  const { user } = await requireAdmin("FINANCE");
  await rateLimit(`dispatch:${user.id}`, 60, 600);
  const body = (await req.json().catch(() => null)) as { saleId?: unknown } | null;
  if (typeof body?.saleId !== "string" || !body.saleId) throw new AppError("VALIDATION", "Venda inválida.");
  const r = await sendSaleDocs({ id: user.id, name: user.name }, body.saleId);
  revalidatePath("/admin/financeiro");
  return r;
});
