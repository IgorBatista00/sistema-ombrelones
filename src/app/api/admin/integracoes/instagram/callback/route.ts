import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/modules/auth/session";
import { completeIgConnection } from "@/modules/integrations/instagram/service";

/** Retorno do login do Instagram: confere o state, troca o código pelo token (guardado criptografado) e volta à aba Marketing. */
export async function GET(req: NextRequest) {
  const { user } = await requireAdmin("DASHBOARD");
  const back = (status: string, det?: string) => {
    const res = NextResponse.redirect(new URL(`/admin/marketing?fonte=instagram&ig=${status}${det ? `&det=${encodeURIComponent(det.slice(0, 300))}` : ""}`, req.url));
    res.cookies.delete({ name: "ig_oauth_state", path: "/api/admin/integracoes/instagram" });
    return res;
  };
  const url = new URL(req.url);
  if (url.searchParams.get("error")) return back("negado");
  const code = (url.searchParams.get("code") ?? "").replace(/#_$/, ""), state = url.searchParams.get("state") ?? "";
  const saved = req.cookies.get("ig_oauth_state")?.value ?? "";
  const same = saved.length > 0 && saved.length === state.length && timingSafeEqual(Buffer.from(saved), Buffer.from(state));
  if (!code || !same) return back("invalido");
  try {
    await completeIgConnection(user.id, code);
    return back("conectado");
  } catch (e) {
    console.error("instagram.callback", e instanceof AppError ? `${e.code} ${e.message}` : "erro"); // nunca registrar código/token
    return back("erro", e instanceof AppError ? e.message : undefined);
  }
}
