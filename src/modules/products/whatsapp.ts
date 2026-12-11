import "server-only";
import { db } from "@/lib/db";
import { absUrl } from "@/lib/seo";
import { waDescription } from "./whatsapp-rules";

export async function whatsappCatalog() {
  const list = await db.product.findMany({
    where: { isActive: true, deletedAt: null },
    orderBy: [{ category: { position: "asc" } }, { name: "asc" }],
    include: {
      category: { select: { name: true, slug: true } },
      images: { orderBy: { position: "asc" }, select: { id: true, url: true } },
      variants: { where: { isActive: true }, orderBy: { position: "asc" }, select: { sizeLabel: true, color: true, finish: true } },
    },
  });
  return list.map((p) => ({
    id: p.id,
    name: p.name,
    code: p.code,
    category: p.category.name,
    categorySlug: p.category.slug,
    images: p.images.map((i) => i.url),
    link: absUrl(`/produtos/${p.slug}`),
    description: waDescription(p),
  }));
}
