import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { BannersManager } from "@/components/admin/banners-manager";
import { allBanners } from "@/modules/marketing/banners";

export const metadata = { title: "Banners da loja" };

export default async function BannersPage() {
  await requireAdminPage("PRODUCTS");
  const banners = await allBanners();
  return (
    <>
      <PageHead title="Banners da loja" subtitle="Imagens do carrossel da página inicial. Passam sozinhas a cada 6 segundos; o cliente também pode passar com as setas ou deslizando no celular." />
      <BannersManager banners={banners} />
    </>
  );
}
