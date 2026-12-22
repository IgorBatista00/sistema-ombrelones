import { db } from "@/lib/db";
import { requireAdminPage } from "@/modules/auth/session";
import { categoryRank } from "@/modules/pricing/category-order";
import { PageHead } from "@/components/admin/ui";
import { CatalogForm } from "@/components/admin/catalog-form";

export const metadata = { title: "Catálogo" };

/** Gerar catálogo em PDF com a marca: produtos ativos do site, foto, descrição, QR code e os preços escolhidos. */
export default async function CatalogPage() {
  const v = await requireAdminPage("ORDERS");
  const isAdm = v.admin.level === "ADM";
  const [tables, own, cats] = await Promise.all([
    isAdm ? db.salesTable.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
    !isAdm && v.admin.salesTableId ? db.salesTable.findUnique({ where: { id: v.admin.salesTableId }, select: { name: true } }) : null,
    db.category.findMany({ select: { slug: true, name: true, _count: { select: { products: { where: { deletedAt: null, isActive: true } } } } } }),
  ]);
  const categories = cats.filter((c) => c._count.products > 0).sort((a, b) => categoryRank(a.name) - categoryRank(b.name) || a.name.localeCompare(b.name, "pt-BR")).map((c) => ({ slug: c.slug, name: c.name, count: c._count.products }));
  return (
    <>
      <PageHead title="Catálogo" subtitle="PDF com a marca Ombrelar, montado a partir dos produtos ativos do site: foto, descrição, opções, QR code para a página do produto e os seus contatos." />
      <CatalogForm isAdm={isAdm} ownTable={own?.name ?? null} tables={tables} categories={categories} />
    </>
  );
}
