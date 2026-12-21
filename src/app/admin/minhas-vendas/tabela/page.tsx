import Link from "next/link";
import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { salesTableEditor } from "@/modules/pricing/sales-tables";
import { SalesTableEditor } from "@/components/admin/sales-table-editor";

export const metadata = { title: "Minha tabela de venda" };

/** O usuário vê a própria tabela de venda (somente leitura; só o Adm altera). */
export default async function MyTable() {
  const { admin } = await requireAdminPage("ORDERS");
  const data = admin.salesTableId ? await salesTableEditor(admin.salesTableId).catch(() => null) : null;
  if (!data) return (
    <>
      <PageHead title="Minha tabela de venda" />
      <div className="card p-8 text-center text-sm text-muted">Você não tem uma tabela de venda. Seus orçamentos usam o preço normal do site. <Link className="link" href="/admin/minhas-vendas">Voltar</Link></div>
    </>
  );
  return (
    <>
      <PageHead title={`Minha tabela · ${data.table!.name}`} subtitle="Os valores que você usa nos orçamentos (somente leitura: só o Adm altera)." />
      <SalesTableEditor table={data.table} rows={data.rows.map((r) => ({ ...r, sitePriceCents: null }))} categories={data.categories} users={data.users} otherTables={{}} readOnly backHref="/admin/minhas-vendas" />
    </>
  );
}
