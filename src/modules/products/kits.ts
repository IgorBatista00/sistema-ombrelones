import "server-only";
import { z } from "zod";
import type { AvailabilityMode, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { MAX_KIT_COMPONENTS, expandKitLines, kitAvailable, kitCost } from "./kit-rules";

type Db = Prisma.TransactionClient | typeof db;

const compSelect = {
  quantity: true, position: true,
  variant: { select: { id: true, sku: true, name: true, availability: true, isActive: true, leadTimeDays: true, stock: { select: { onHand: true, reserved: true, avgCostCents: true } },
    product: { select: { id: true, name: true, slug: true, code: true, isActive: true, deletedAt: true, costFinalCents: true, images: { orderBy: { position: "asc" as const }, take: 1, select: { url: true, alt: true } } } } } },
} as const;

/** Variação-conjunto → itens (com estoque e custo). Só traz as variações que são de produtos-conjunto. */
export async function kitComponentsOf(dbx: Db, variantIds: string[]) {
  const ids = [...new Set(variantIds)].filter(Boolean);
  if (!ids.length) return new Map<string, KitComp[]>();
  const rows = await dbx.productVariant.findMany({
    where: { id: { in: ids }, product: { kitItems: { some: {} } } },
    select: { id: true, product: { select: { kitItems: { orderBy: { position: "asc" }, select: compSelect } } } },
  });
  return new Map(rows.map((r) => [r.id, r.product.kitItems.map(toComp)]));
}
export type KitComp = ReturnType<typeof toComp>;
function toComp(k: { quantity: number; variant: { id: string; sku: string; name: string | null; availability: AvailabilityMode; isActive: boolean; leadTimeDays: number | null; stock: { onHand: number; reserved: number; avgCostCents: number | null } | null; product: { id: string; name: string; slug: string; code: string | null; isActive: boolean; deletedAt: Date | null; costFinalCents: number | null; images: { url: string; alt: string }[] } } }) {
  const v = k.variant;
  return {
    variantId: v.id, sku: v.sku, quantity: k.quantity, productId: v.product.id, productName: v.product.name, variantName: v.name, slug: v.product.slug, code: v.product.code,
    image: v.product.images[0] ?? null, visible: v.product.isActive && !v.product.deletedAt && v.isActive,
    madeToOrder: v.availability === "MADE_TO_ORDER", unavailable: v.availability === "UNAVAILABLE" || !v.isActive || !v.product.isActive || !!v.product.deletedAt,
    onHand: v.stock?.onHand ?? 0, reserved: v.stock?.reserved ?? 0, leadTimeDays: v.leadTimeDays,
    avgCostCents: v.stock?.avgCostCents ?? v.product.costFinalCents, costFinalCents: v.product.costFinalCents,
  };
}

/**
 * Troca o estoque das variações-conjunto pelo estoque calculado dos itens (o conjunto não tem estoque próprio).
 * Todos os itens sob encomenda → o conjunto aparece sob encomenda (maior prazo entre eles).
 */
export async function applyKitStock<V extends { id: string; availability: AvailabilityMode; leadTimeDays: number | null; stock: { onHand: number; reserved: number } | null }>(variants: V[], dbx: Db = db) {
  const kits = await kitComponentsOf(dbx, variants.map((v) => v.id));
  for (const v of variants) {
    const comps = kits.get(v.id); if (!comps) continue;
    const avail = kitAvailable(comps);
    if (avail == null) { v.availability = "MADE_TO_ORDER"; v.leadTimeDays = Math.max(0, ...comps.map((c) => c.leadTimeDays ?? 0)) || null; v.stock = { ...(v.stock ?? {}), onHand: 0, reserved: 0 } as V["stock"]; }
    else if (v.availability !== "UNAVAILABLE") { v.availability = "STOCK"; v.stock = { ...(v.stock ?? {}), onHand: avail, reserved: 0 } as V["stock"]; }
  }
  return kits;
}

/** Linhas do pedido com conjuntos → linhas pelos itens (para reservar/baixar o estoque certo). */
export async function expandOrderLines<L extends { variantId: string; quantity: number; sku: string; madeToOrder: boolean }>(dbx: Db, lines: L[]) {
  const kits = await kitComponentsOf(dbx, lines.map((l) => l.variantId));
  if (!kits.size) return lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity, sku: l.sku, madeToOrder: l.madeToOrder }));
  return expandKitLines(lines, new Map([...kits].map(([k, cs]) => [k, cs.map((c) => ({ variantId: c.variantId, quantity: c.quantity, sku: c.sku, madeToOrder: c.madeToOrder }))])));
}

/** Custo dos produtos-conjunto pela soma dos itens: "final" (custo do cadastro) ou "medio" (custo médio do estoque). */
export async function kitCostsByProduct(productIds: string[], basis: "final" | "medio" = "final") {
  if (!productIds.length) return new Map<string, number | null>();
  const items = await db.productKitItem.findMany({ where: { productId: { in: productIds } }, select: { productId: true, ...compSelect } });
  const by = new Map<string, { costCents: number | null; quantity: number }[]>();
  for (const it of items) { const c = toComp(it); by.set(it.productId, [...(by.get(it.productId) ?? []), { costCents: basis === "final" ? c.costFinalCents : c.avgCostCents, quantity: c.quantity }]); }
  return new Map([...by].map(([pid, parts]) => [pid, kitCost(parts)]));
}

export async function getKitItems(productId: string) {
  const items = await db.productKitItem.findMany({ where: { productId }, orderBy: { position: "asc" }, select: compSelect });
  return items.map(toComp);
}

const saveSchema = z.array(z.object({ variantId: z.string().min(1).max(40), quantity: z.coerce.number().int().min(1, "Quantidade mínima 1.").max(99) }))
  .max(MAX_KIT_COMPONENTS, `Um conjunto pode ter até ${MAX_KIT_COMPONENTS} itens.`);

/** Define os itens do conjunto (lista vazia = deixa de ser conjunto). Recalcula o custo final do conjunto. */
export async function saveKitItems(actorId: string, productId: string, raw: unknown) {
  const p = saveSchema.safeParse(raw);
  if (!p.success) throw new AppError("VALIDATION", p.error.issues[0]?.message ?? "Itens inválidos.", 422);
  const items = p.data;
  if (new Set(items.map((i) => i.variantId)).size !== items.length) throw new AppError("VALIDATION", "O mesmo item aparece duas vezes no conjunto. Aumente a quantidade em vez de repetir.", 422);
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true, variants: { select: { id: true } } } });
  if (!product) throw new AppError("NOT_FOUND", "Produto não encontrado.", 404);
  const comps = await db.productVariant.findMany({ where: { id: { in: items.map((i) => i.variantId) } }, select: { id: true, sku: true, productId: true, product: { select: { costFinalCents: true, kitItems: { select: { id: true }, take: 1 } } } } });
  if (comps.length !== items.length) throw new AppError("VALIDATION", "Um dos itens não existe mais no cadastro.", 422);
  const self = comps.find((c) => c.productId === productId);
  if (self) throw new AppError("VALIDATION", "O conjunto não pode conter ele mesmo.", 422);
  const nested = comps.find((c) => c.product.kitItems.length);
  if (nested) throw new AppError("VALIDATION", `O item ${nested.sku} já é um conjunto. Use os produtos avulsos.`, 422);
  if (items.length) {
    const inOtherKitAsComponent = await db.productKitItem.findFirst({ where: { variantId: { in: product.variants.map((v) => v.id) } }, select: { product: { select: { name: true } } } });
    if (inOtherKitAsComponent) throw new AppError("VALIDATION", `Este produto é item do conjunto "${inOtherKitAsComponent.product.name}" e não pode virar conjunto.`, 422);
  }
  const cost = items.length ? kitCost(items.map((i) => ({ costCents: comps.find((c) => c.id === i.variantId)!.product.costFinalCents, quantity: i.quantity }))) : undefined;
  await db.$transaction(async (tx) => {
    await tx.productKitItem.deleteMany({ where: { productId } });
    if (items.length) await tx.productKitItem.createMany({ data: items.map((i, n) => ({ productId, variantId: i.variantId, quantity: i.quantity, position: n })) });
    if (cost !== undefined) await tx.product.update({ where: { id: productId }, data: { costFinalCents: cost, costUpdatedAt: new Date() } });
    await tx.auditLog.create({ data: { actorId, action: "product.kit", entity: "Product", entityId: productId, after: { items, costFinalCents: cost ?? null } as Prisma.InputJsonValue } });
  });
  return { count: items.length, costFinalCents: cost ?? null };
}

/** Embalagens do conjunto sem embalagem própria: as dos itens (× quantidade de cada item no conjunto). */
export async function kitPackagesOf(variantIds: string[]) {
  const kits = await db.productVariant.findMany({
    where: { id: { in: [...new Set(variantIds)] }, product: { kitItems: { some: {} } } },
    select: { id: true, product: { select: { kitItems: { select: { quantity: true, variant: { select: { packages: true, product: { select: { packages: { orderBy: { position: "asc" } } } } } } } } } } },
  });
  return new Map(kits.map((k) => [k.id, k.product.kitItems.flatMap((it) => {
    const pk = it.variant.packages.length ? it.variant.packages : it.variant.product.packages.map((p) => ({ ...p, weightG: p.weightG ?? 0 }));
    return pk.map((p) => ({ ...p, quantity: p.quantity * it.quantity }));
  })]));
}

const slugify = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "conjunto";
const createSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome ao conjunto.").max(160),
  code: z.string().trim().toUpperCase().max(40).optional().default(""),
  description: z.string().trim().max(5000).optional().default(""),
  priceCents: z.number().int().positive().max(1_000_000_000).nullable().optional(),
  items: z.array(z.object({ variantId: z.string().min(1).max(40), qty: z.number().int().min(1).max(99) })).min(1, "Escolha os itens do conjunto.").max(MAX_KIT_COMPONENTS),
});

/**
 * Cria o produto-conjunto no site: nome, código, descrição, categoria e fotos vindos dos itens, preço do conjunto e a composição.
 * Fica OCULTO na loja para você revisar (fotos, descrição, embalagem) e então ativar.
 */
export async function createKitProduct(actorId: string, raw: unknown) {
  const p = createSchema.safeParse(raw);
  if (!p.success) throw new AppError("VALIDATION", p.error.issues[0]?.message ?? "Dados inválidos.", 422);
  const d = p.data;
  const comps = await db.productVariant.findMany({
    where: { id: { in: d.items.map((i) => i.variantId) } },
    select: { id: true, name: true, product: { select: { id: true, name: true, categoryId: true, description: true, images: { orderBy: { position: "asc" }, take: 1, select: { url: true, alt: true } } } } },
  });
  if (comps.length !== new Set(d.items.map((i) => i.variantId)).size) throw new AppError("VALIDATION", "Um dos itens não existe mais no cadastro.", 422);
  const ordered = d.items.map((i) => ({ ...i, v: comps.find((c) => c.id === i.variantId)! }));
  let code = (d.code || `KIT-${Date.now().toString(36).toUpperCase()}`).replace(/[^A-Z0-9._\-/]/g, "-");
  if (await db.product.findUnique({ where: { code } }) || await db.productVariant.findUnique({ where: { sku: code } })) code = `${code}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  let slug = slugify(d.name);
  if (await db.product.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36).slice(-5)}`;
  const description = d.description || `Conjunto com: ${ordered.map((o) => `${o.qty}x ${o.v.product.name}`).join(", ")}.`;
  const list = await db.priceList.findFirst({ where: { isDefault: true } });
  const product = await db.$transaction(async (tx) => {
    const prod = await tx.product.create({ data: {
      code, slug, name: d.name, description, categoryId: ordered[0].v.product.categoryId, isActive: false,
      internalNotes: "Criado a partir da Lojista Tabela (Conjuntos). Revise fotos, descrição e embalagem e ative para aparecer na loja.",
      images: { create: ordered.filter((o) => o.v.product.images[0]).map((o, n) => ({ url: o.v.product.images[0].url, alt: o.v.product.images[0].alt || o.v.product.name, position: n })) },
      variants: { create: { sku: code, name: null, availability: "STOCK", isActive: true } },
    }, select: { id: true, variants: { select: { id: true } } } });
    await tx.productKitItem.createMany({ data: ordered.map((o, n) => ({ productId: prod.id, variantId: o.variantId, quantity: o.qty, position: n })) });
    if (d.priceCents && list) await tx.price.create({ data: { variantId: prod.variants[0].id, priceListId: list.id, amountCents: d.priceCents } });
    await tx.auditLog.create({ data: { actorId, action: "product.kit.create", entity: "Product", entityId: prod.id, after: { name: d.name, code, items: d.items, priceCents: d.priceCents ?? null } as Prisma.InputJsonValue } });
    return prod;
  });
  // custo final do conjunto = soma dos itens
  const cost = (await kitCostsByProduct([product.id])).get(product.id) ?? null;
  if (cost != null) await db.product.update({ where: { id: product.id }, data: { costFinalCents: cost, costUpdatedAt: new Date() } });
  return { id: product.id };
}
