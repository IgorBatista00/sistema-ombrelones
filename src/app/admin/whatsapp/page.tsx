import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { whatsappCatalog } from "@/modules/products/whatsapp";
import { WhatsappCatalog } from "@/components/admin/whatsapp-catalog";

export const metadata = { title: "Catálogo WhatsApp" };

export default async function WhatsappPage() {
  await requireAdminPage("PRODUCTS");
  const items = await whatsappCatalog();
  const noPhoto = items.filter((i) => !i.images.length).length;
  return (
    <>
      <PageHead title="Catálogo WhatsApp" subtitle="Fotos com a marca e textos prontos para cadastrar cada produto no catálogo do WhatsApp Business. Abra esta página no celular." />
      <div className="card mb-4 p-4 text-sm">
        <p className="font-medium">Como cadastrar cada produto</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
          <li>Aqui: toque em <b>Baixar foto principal</b>. A foto vai para a galeria/downloads do celular.</li>
          <li>No WhatsApp Business: <b>Ferramentas comerciais → Catálogo → Adicionar item</b> e escolha a foto.</li>
          <li>Volte aqui e use <b>Copiar nome</b>, <b>Copiar descrição</b>, <b>Copiar link</b> e <b>Copiar código</b>, colando cada um no campo de mesmo nome.</li>
          <li>Deixe o preço em branco: o cliente pede o orçamento pela conversa.</li>
        </ol>
        {noPhoto > 0 && <p className="mt-2 text-danger">{noPhoto} produto{noPhoto > 1 ? "s estão" : " está"} sem foto. Cadastre a foto em Produtos antes de colocar no catálogo.</p>}
      </div>
      <WhatsappCatalog items={items} />
    </>
  );
}
