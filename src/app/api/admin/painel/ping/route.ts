import { route } from "@/lib/route";
import { AppError } from "@/lib/errors";
import { getViewer, renewSession } from "@/modules/auth/session";

/** POST — o Painel aberto (ex.: na TV) renova a sessão para não deslogar por tempo. */
export const POST = route(async () => {
  const v = await getViewer();
  if (!v.admin || (v.admin.level !== "APRESENTACAO" && !v.admin.permissions.includes("DASHBOARD"))) throw new AppError("FORBIDDEN", "Acesso restrito.", 403);
  return { renewed: await renewSession() };
});
