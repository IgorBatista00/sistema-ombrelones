import { NextResponse } from "next/server";
import { googleAuthUrl, isGoogleConfigured, newGoogleFlow } from "@/modules/auth/google";

const safe = (p: string | null) => (p && p.startsWith("/") && !p.startsWith("//") ? p : "");

/** Inicia "Continuar com o Google": guarda state, PKCE e a página de retorno em cookie httpOnly (10 min). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!isGoogleConfigured()) return NextResponse.redirect(new URL("/entrar?erro=google-pendente", req.url));
  const f = newGoogleFlow();
  const res = NextResponse.redirect(googleAuthUrl(f.state, f.challenge));
  res.cookies.set("g_oauth", JSON.stringify({ s: f.state, v: f.verifier, n: safe(url.searchParams.get("next")) }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/api/auth/google",
  });
  return res;
}
