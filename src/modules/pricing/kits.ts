import "server-only";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

/** Conjuntos da aba Lojista Tabela (até 3 itens cada). Ficam salvos no sistema para aparecer em qualquer computador. */
export const MAX_KIT_ITEMS = 3;
const kitSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().max(120),
  code: z.string().trim().max(40).optional().default(""),
  description: z.string().trim().max(600).optional().default(""),
  items: z.array(z.object({ variantId: z.string().min(1).max(40), qty: z.number().int().min(1).max(99), ipiPct: z.number().min(0).max(100).nullable().optional() })).max(MAX_KIT_ITEMS, `Cada conjunto pode ter até ${MAX_KIT_ITEMS} itens.`),
  priceCents: z.number().int().positive().max(1_000_000_000).nullable().optional().default(null),
});
export type Kit = z.infer<typeof kitSchema>;
const KEY = "lojistaKits";

export async function getKits(): Promise<Kit[]> {
  const s = await db.setting.findUnique({ where: { key: KEY } }).catch(() => null);
  const p = z.array(kitSchema).safeParse(s?.value ?? []);
  return p.success ? p.data : [];
}

export async function saveKits(actorId: string, raw: unknown) {
  const p = z.array(kitSchema).max(200).safeParse(raw);
  if (!p.success) throw new AppError("VALIDATION", p.error.issues[0]?.message ?? "Conjunto inválido.", 422);
  p.data.forEach((k, i) => {
    if (k.name.length < 2) throw new AppError("VALIDATION", `Dê um nome ao conjunto ${i + 1}.`, 422);
    if (!k.items.length) throw new AppError("VALIDATION", `Escolha pelo menos um item no conjunto "${k.name}".`, 422);
  });
  const ids = [...new Set(p.data.flatMap((k) => k.items.map((i) => i.variantId)))];
  const found = new Set((await db.productVariant.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((v) => v.id));
  const missing = p.data.find((k) => k.items.some((i) => !found.has(i.variantId)));
  if (missing) throw new AppError("VALIDATION", `Um item do conjunto "${missing.name}" não existe mais no cadastro. Escolha outro.`, 422);
  const value = p.data as unknown as Prisma.InputJsonValue;
  await db.$transaction([
    db.setting.upsert({ where: { key: KEY }, update: { value, updatedBy: actorId }, create: { key: KEY, value, updatedBy: actorId } }),
    db.auditLog.create({ data: { actorId, action: "lojista.kits", entity: "Setting", entityId: KEY, after: { kits: p.data.length } } }),
  ]);
  return p.data;
}

// ---------------------------------------------------------------------
// IPI por produto (alíquota de cada produto; não é padrão para todos)
// ---------------------------------------------------------------------
const IPI_KEY = "lojistaIpi";
export async function getIpiMap(): Promise<Record<string, number>> {
  const s = await db.setting.findUnique({ where: { key: IPI_KEY } }).catch(() => null);
  const v = (s?.value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(v).filter(([, n]) => typeof n === "number" && n >= 0 && n <= 100)) as Record<string, number>;
}
export async function setProductIpi(actorId: string, productId: string, pct: number | null) {
  if (pct != null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) throw new AppError("VALIDATION", "IPI deve ficar entre 0% e 100%.", 422);
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) throw new AppError("NOT_FOUND", "Produto não encontrado.", 404);
  await db.$transaction(async (tx) => {
    const cur = await tx.setting.findUnique({ where: { key: IPI_KEY } });
    const map = { ...((cur?.value ?? {}) as Record<string, number>) };
    if (pct == null) delete map[productId]; else map[productId] = Math.round(pct * 100) / 100;
    const value = map as unknown as Prisma.InputJsonValue;
    await tx.setting.upsert({ where: { key: IPI_KEY }, update: { value, updatedBy: actorId }, create: { key: IPI_KEY, value, updatedBy: actorId } });
    await tx.auditLog.create({ data: { actorId, action: "lojista.ipi", entity: "Product", entityId: productId, after: { ipiPct: pct } } });
  });
}
