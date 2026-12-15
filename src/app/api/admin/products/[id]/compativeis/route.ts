import { z } from "zod";
import { revalidatePath } from "next/cache";
import { route, parseBody } from "@/lib/route";
import { AppError } from "@/lib/errors";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/auth/session";

const body = z.object({ ids: z.array(z.string().min(1)).max(30) });

/** PUT /api/admin/products/:id/compativeis — define a lista (na ordem) de itens compatíveis do produto. */
export const PUT = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { user } = await requireAdmin("PRODUCTS");
  const { id } = await params;
  const { ids: raw } = await parseBody(req, body);
  const ids = [...new Set(raw)].filter((x) => x !== id);
  const product = await db.product.findUnique({ where: { id }, select: { slug: true } });
  if (!product) throw new AppError("NOT_FOUND", "Produto não encontrado.", 404);
  const found = await db.product.count({ where: { id: { in: ids }, deletedAt: null } });
  if (found !== ids.length) throw new AppError("INVALID_PRODUCTS", "Algum produto escolhido não existe mais. Recarregue a página.");
  await db.$transaction([
    db.productCompatible.deleteMany({ where: { productId: id } }),
    db.productCompatible.createMany({ data: ids.map((compatibleId, position) => ({ productId: id, compatibleId, position })) }),
    db.auditLog.create({ data: { actorId: user.id, action: "product.compatibles", entity: "Product", entityId: id, after: { ids } } }),
  ]);
  revalidatePath(`/produtos/${product.slug}`);
  return { ids };
});
