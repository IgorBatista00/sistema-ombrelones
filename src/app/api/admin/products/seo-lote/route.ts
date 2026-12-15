import { z } from "zod";
import { revalidatePath } from "next/cache";
import { route, parseBody } from "@/lib/route";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/auth/session";
import { cleanTags } from "@/modules/catalog/search";

// null/ausente = mantém o que já está cadastrado
const opt = (max: number) => z.string().trim().max(max).nullable().optional();
const body = z.object({
  items: z.array(z.object({ slug: z.string().min(1), seoTitle: opt(70), seoDescription: opt(170), tags: opt(500) })).min(1).max(500),
});

/**
 * PUT /api/admin/products/seo-lote — atualiza título SEO, descrição SEO e palavras-chave de vários produtos (pelo slug).
 * Só altera produtos que já existem; não cria nada. Registra auditoria com os valores anteriores.
 */
export const PUT = route(async (req) => {
  const { user } = await requireAdmin("PRODUCTS");
  const { items } = await parseBody(req, body);
  const found = await db.product.findMany({ where: { slug: { in: items.map((i) => i.slug) } }, select: { id: true, slug: true, seoTitle: true, seoDescription: true, tags: true } });
  const bySlug = new Map(found.map((p) => [p.slug, p]));
  const missing = items.filter((i) => !bySlug.has(i.slug)).map((i) => i.slug);
  let updated = 0;
  for (const i of items) {
    const p = bySlug.get(i.slug);
    if (!p) continue;
    const data = {
      ...(i.seoTitle ? { seoTitle: i.seoTitle } : {}),
      ...(i.seoDescription ? { seoDescription: i.seoDescription } : {}),
      ...(i.tags ? { tags: cleanTags(i.tags) } : {}),
    };
    if (!Object.keys(data).length) continue;
    await db.$transaction([
      db.product.update({ where: { id: p.id }, data }),
      db.auditLog.create({ data: { actorId: user.id, action: "product.seo_bulk", entity: "Product", entityId: p.id, before: { seoTitle: p.seoTitle, seoDescription: p.seoDescription, tags: p.tags }, after: data } }),
    ]);
    revalidatePath(`/produtos/${p.slug}`);
    updated++;
  }
  return { updated, missing };
});
