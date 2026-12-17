import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { simulatorRows } from "@/modules/pricing/simulator";
import { LojistaSimulator } from "@/components/admin/lojista-simulator";
import { getKits } from "@/modules/pricing/kits";

export const metadata = { title: "Lojista Tabela" };

/** Simulador de preços: custo médio + imposto + taxas → lucro e margem. Só leitura no sistema. */
export default async function LojistaTabela() {
  await requireAdminPage("PRODUCTS");
  const [{ rows, categories }, kits] = await Promise.all([simulatorRows(), getKits()]);
  return (
    <>
      <PageHead title="Lojista Tabela" subtitle="Simule preços de venda: custo médio do produto, imposto e taxas em %, e veja o lucro em R$ e a margem em %." />
      <LojistaSimulator rows={rows} categories={categories} kits={kits} />
    </>
  );
}
