import { NextResponse } from "next/server";
import { requireAdmin } from "@/modules/auth/session";
import { disconnectIg } from "@/modules/integrations/instagram/service";

/** Desconecta o Instagram (apaga o token guardado). POST de formulário do painel. */
export async function POST(req: Request) {
  const { user } = await requireAdmin("DASHBOARD");
  await disconnectIg(user.id);
  return NextResponse.redirect(new URL("/admin/marketing?fonte=instagram&ig=desconectado", req.url), 303);
}
