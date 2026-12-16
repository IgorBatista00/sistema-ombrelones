import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { PoForm } from "@/components/admin/po-form";
import { poFormData } from "@/modules/purchase-orders/service";
import { getSiteSettings } from "@/modules/companies/site-settings";

export const metadata = { title: "Nova ordem de compra" };

export default async function NewPurchaseOrder() {
  await requireAdminPage("STOCK");
  const [{ suppliers, variants, nextCode }, s] = await Promise.all([poFormData(), getSiteSettings()]);
  return (
    <>
      <PageHead title="Nova ordem de compra" subtitle="Monte o pedido ao fornecedor: itens com foto, valores e IPI. Depois de salvar, dá para imprimir ou salvar em PDF." />
      <PoForm suppliers={suppliers} variants={variants} nextCode={nextCode}
        company={{ brandName: s.brandName, legalName: s.legalName, cnpj: s.cnpj, address: s.address, phone: s.phone, email: s.email }} />
    </>
  );
}
