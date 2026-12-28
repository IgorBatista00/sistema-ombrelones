import { requireAdminPage } from "@/modules/auth/session";
import { dashboardPeriod, PERIODS } from "@/modules/admin/channel-sales";
import { painelData } from "./data";
import { Painel } from "./painel";

export const metadata = { title: "Painel (teste)" };

/**
 * PAINEL (TESTE) — versão alternativa do Dashboard para avaliação.
 * Para remover: apagar a pasta src/app/admin/painel-teste e a linha "/admin/painel-teste" em src/modules/admin/menu.ts.
 */
export default async function PainelTeste({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const { user, admin } = await requireAdminPage("DASHBOARD");
  const p = dashboardPeriod(await searchParams);
  const d = await painelData(p.de, p.ate, admin.permissions.includes("DASHBOARD"));
  return <Painel d={d} name={user.name} periodLabel={p.label} periods={PERIODS} current={p.key} />;
}
