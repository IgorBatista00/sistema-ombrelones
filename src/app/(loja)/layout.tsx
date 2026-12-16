import { Header, whatsappHref } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { SocialFloat } from "@/components/layout/social-float";
import { getSiteSettings } from "@/modules/companies/site-settings";
import { listCategories } from "@/modules/catalog/queries";
import { VisitTracker } from "@/components/shop/visit-tracker";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [s, categories] = await Promise.all([getSiteSettings(), listCategories()]);
  return (
    <>
      <Header s={s} categories={categories.map((c) => ({ slug: c.slug, name: c.name, imageUrl: c.imageUrl }))} />
      <main id="conteudo" className="flex-1">{children}</main>
      <VisitTracker />
      <SocialFloat whatsappHref={whatsappHref(s.whatsapp)} instagram={s.instagram} />
      <Footer s={s} categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} />
    </>
  );
}
