import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { Notice } from "@/components/ui/misc";
import { PurchaseForm } from "@/components/admin/purchase-form";
import { purchaseFormData } from "@/modules/inventory/purchase-view";

export const metadata = { title: "Alterar compra" };
const money = (c: number) => (c ? (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
const pct = (bps: number) => (bps ? String(bps / 100).replace(".", ",") : "");

export default async function EditPurchase({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage("STOCK");
  const { id } = await params;
  const { purchase: p, suppliers, variants } = await purchaseFormData(id);
  if (!p) notFound();
  return (
    <>
      <PageHead title={`Alterar compra · NF ${p.invoiceNumber}`} subtitle="Corrija os dados da nota. Ao salvar, a entrada antiga é estornada e lançada de novo: saldo e custo médio são recalculados."
        action={<Link href={`/admin/estoque/compras/${p.id}`} className="inline-flex h-10 items-center rounded border border-line px-4 text-sm hover:bg-ink/5">Voltar</Link>} />
      <div className="mb-4"><Notice tone="warning">“Médio atual” e o saldo mostrados abaixo já desconsideram esta nota. Se parte das unidades já saiu do estoque, não dá para reduzir a quantidade abaixo do que saiu.</Notice></div>
      <PurchaseForm suppliers={suppliers} variants={variants} edit={{ id: p.id, initial: {
        supplierId: p.supplierId, invoiceNumber: p.invoiceNumber, issuedAt: p.issuedAt.toISOString().slice(0, 10), freight: money(p.freightCents), other: money(p.otherCents),
        items: p.items.map((i) => ({ variantId: i.variantId, quantity: String(i.quantity), unitCost: money(i.unitCostCents), ipi: pct(i.ipiBps) })),
      } }} />
    </>
  );
}
