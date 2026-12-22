import { notFound, redirect } from "next/navigation";
import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { listSalesTables, salesTableEditor } from "@/modules/pricing/sales-tables";
import { SalesTableEditor } from "@/components/admin/sales-table-editor";

export const metadata = { title: "Tabela de venda" };

/** Nova tabela (id = "nova") ou edição: todos os produtos com o valor de venda e o IPI da tabela. */
export default async function SalesTablePage({ params }: { params: Promise<{ id: string }> }) {
  const { admin } = await requireAdminPage("PRODUCTS");
  const isAdm = admin.level === "ADM";
  const { id } = await params;
  if (!isAdm && id === "nova") redirect("/admin/lojista-tabela");
  if (admin.level === "COMERCIAL" && id !== admin.salesTableId) notFound(); // o Comercial só vê a tabela dele
  const data = await salesTableEditor(id === "nova" ? null : id).catch(() => null);
  if (!data) notFound();
  const others = Object.fromEntries((await listSalesTables()).map((t) => [t.id, t.name]));
  return (
    <>
      <PageHead title={data.table ? `Tabela · ${data.table.name}` : "Nova tabela"} subtitle={isAdm ? "Coloque o valor de venda de cada produto e escolha quem vai usar esta tabela nos orçamentos. Produtos sem valor ficam fora da tabela." : "Valores desta tabela de venda (somente leitura)."} />
      <SalesTableEditor table={data.table} rows={isAdm ? data.rows : data.rows.map((r) => ({ ...r, sitePriceCents: null }))} categories={data.categories} users={data.users} otherTables={others} readOnly={!isAdm} backHref={admin.level === "COMERCIAL" ? "/admin/minhas-vendas" : "/admin/lojista-tabela"} />
    </>
  );
}
