import { route } from "@/lib/route";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/modules/auth/session";
import { setGoal } from "@/app/admin/painel/goal";

/** POST { month: "2026-12", cents } — define a meta do mês do Painel (Adm ou quem tem Financeiro). */
export const POST = route(async (req) => {
  const { user, admin } = await requireAdmin("DASHBOARD");
  if (admin.level !== "ADM" && !admin.permissions.includes("FINANCE")) throw new AppError("FORBIDDEN", "Só o Adm ou o Financeiro definem a meta.", 403);
  const b = (await req.json().catch(() => null)) as { month?: unknown; cents?: unknown } | null;
  const cents = b?.cents == null || b.cents === "" ? null : Number(b.cents);
  if (typeof b?.month !== "string" || (cents != null && (!Number.isFinite(cents) || cents < 0 || cents > 1e13))) throw new AppError("VALIDATION", "Meta inválida.");
  await setGoal(b.month, cents, { id: user.id, name: user.name });
  return { ok: true };
});
