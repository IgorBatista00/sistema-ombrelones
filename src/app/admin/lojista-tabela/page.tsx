import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { simulatorRows } from "@/modules/pricing/simulator";
import { LojistaSimulator } from "@/components/admin/lojista-simulator";
import { getIpiMap, getKits } from "@/modules/pricing/kits";
import { listSalesTables } from "@/modules/pricing/sales-tables";
import { SalesTablesList } from "@/components/admin/sales-tables-list";
import Link from "next/link";

export const metadata = { title: "Lojista Tabela" };

/** Simulador de preços: custo médio + imposto + taxas → lucro e margem. Só leitura no sistema. */
export default async function LojistaTabela() {
  const { admin } = await requireAdminPage("PRODUCTS");
  const manage = admin.level === "ADM"; // só o Adm cria e altera; os demais só veem (o Comercial, só a dele)
  const [{ rows, categories }, kits, ipi, all] = await Promise.all([simulatorRows(), getKits(), getIpiMap(), listSalesTables()]);
  const tables = admin.level === "COMERCIAL" ? all.filter((t) => t.id === admin.salesTableId) : all;
  return (
    <>
      <PageHead title="Lojista Tabela" subtitle="Simule preços de venda: custo médio do produto, imposto e taxas em %, IPI de cada produto, e veja o lucro em R$ e a margem em %."
        action={manage ? <Link href="/admin/lojista-tabela/tabelas/nova" className="inline-flex h-10 items-center rounded bg-accent px-5 text-sm text-accent-ink" data-new-table>Nova tabela</Link> : undefined} />
      {(manage || tables.length > 0) && <SalesTablesList manage={manage} tables={tables.map((t) => ({ ...t, updatedAt: t.updatedAt.toISOString() }))} />}
      <LojistaSimulator rows={rows} categories={categories} kits={kits} ipi={ipi} />
    </>
  );
}
