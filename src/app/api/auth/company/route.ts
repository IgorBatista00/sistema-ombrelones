import { route, parseBody } from "@/lib/route";
import { clientIp } from "@/lib/request";
import { AppError } from "@/lib/errors";
import { db } from "@/lib/db";
import { currentSessionId, getViewer } from "@/modules/auth/session";
import { companyForUserSchema, createCompanyForUser } from "@/modules/companies/register";

/** POST /api/auth/company — quem entrou com o Google informa o CNPJ da empresa. */
export const POST = route(async (req) => {
  const viewer = await getViewer();
  if (!viewer.user) throw new AppError("UNAUTHENTICATED", "Entre na sua conta para continuar.", 401);
  const input = await parseBody(req, companyForUserSchema);
  const r = await createCompanyForUser(viewer.user.id, input, { ip: await clientIp() });
  const sid = await currentSessionId();
  if (sid) await db.session.update({ where: { id: sid }, data: { activeCompanyId: r.companyId } });
  return { needsReview: r.needsReview };
});
