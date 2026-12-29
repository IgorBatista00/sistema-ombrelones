import { requirePainelViewer } from "@/modules/auth/session";
import { dashboardPeriod, PERIODS } from "@/modules/admin/channel-sales";
import { painelData } from "./data";
import { getGoal } from "./goal";
import { Painel } from "./painel";

export const metadata = { title: "Painel" };
export const dynamic = "force-dynamic";

/** Painel: visão geral em uma tela (também usado na TV pelo usuário Apresentação). */
export default async function PainelPage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const { user, admin, tv } = await requirePainelViewer();
  const p = dashboardPeriod(await searchParams);
  const d = await painelData(p.de, p.ate, true);
  const goal = await getGoal(d.month.key);
  const canEditGoal = !tv && (admin.level === "ADM" || admin.permissions.includes("FINANCE"));
  return <Painel d={d} goal={goal} canEditGoal={canEditGoal} tv={tv} name={user.name} periodLabel={p.label} periods={PERIODS} current={p.key} />;
}
