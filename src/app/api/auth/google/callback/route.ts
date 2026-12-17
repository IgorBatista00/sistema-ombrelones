import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { safeEqual } from "@/lib/crypto";
import { clientIp } from "@/lib/request";
import { rateLimit } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";
import { createSession } from "@/modules/auth/session";
import { fetchGoogleProfile, signInWithGoogle } from "@/modules/auth/google";

/** Retorno do Google: confere o state, lê o perfil, entra (ou cria a conta) e volta para onde a pessoa estava. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get("g_oauth")?.value;
  jar.delete({ name: "g_oauth", path: "/api/auth/google" });
  const fail = (code: string, msg?: string) => NextResponse.redirect(new URL(`/entrar?erro=${code}${msg ? `&det=${encodeURIComponent(msg)}` : ""}`, req.url));

  let saved: { s: string; v: string; n: string } | null = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch { saved = null; }
  const state = url.searchParams.get("state") ?? "";
  if (url.searchParams.get("error")) return fail("google-cancelado");
  if (!saved || !state || !safeEqual(state, saved.s)) return fail("google-expirado");
  const code = url.searchParams.get("code");
  if (!code) return fail("google-expirado");

  try {
    const ip = await clientIp();
    await rateLimit(`google-login:${ip}`, 30, 900);
    const profile = await fetchGoogleProfile(code, saved.v);
    const r = await signInWithGoogle(profile);
    await createSession(r.userId, r.companyId, { ip, userAgent: (await headers()).get("user-agent") ?? undefined });
    const next = saved.n || "/produtos";
    const to = r.needsCompany ? `/cadastro/empresa?novo=1&next=${encodeURIComponent(next)}` : next;
    return NextResponse.redirect(new URL(to, req.url));
  } catch (e) {
    if (e instanceof AppError) return fail("google", e.message);
    console.error("google.callback", e);
    return fail("google", "Não foi possível concluir o login com o Google. Tente de novo.");
  }
}
