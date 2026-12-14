import { NextResponse } from "next/server";
import { requireAdmin } from "@/modules/auth/session";
import { authorizationUrl, igConfig, newState } from "@/modules/integrations/instagram/client";

const back = (req: Request, status: string) => NextResponse.redirect(new URL(`/admin/marketing?fonte=instagram&ig=${status}`, req.url));

/** Inicia o login do Instagram: guarda o state em cookie httpOnly (10 min) e redireciona. */
export async function GET(req: Request) {
  await requireAdmin("DASHBOARD");
  if (!igConfig().configured) return back(req, "pendente");
  const state = newState();
  const res = NextResponse.redirect(authorizationUrl(state));
  res.cookies.set("ig_oauth_state", state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/api/admin/integracoes/instagram" });
  return res;
}
