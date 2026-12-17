import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { PurchaseForm } from "@/components/admin/purchase-form";
import { purchaseFormData } from "@/modules/inventory/purchase-view";

export default async function NewPurchase() {
  await requireAdminPage("STOCK");
  const { suppliers, variants } = await purchaseFormData();
  return (
    <>
      <PageHead title="Registrar compra" subtitle="Entrada de mercadoria com nota fiscal. O custo médio de cada produto é recalculado automaticamente." />
      <PurchaseForm suppliers={suppliers} variants={variants} />
    </>
  );
}
