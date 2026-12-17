import "server-only";
import { Prisma, type OpeningType } from "@prisma/client";
import { db } from "@/lib/db";
import { getUnitPrices, getVolumePrices } from "@/modules/pricing";
import { availabilityLabel, computeAvailability, type AvailabilityInfo } from "@/modules/inventory/availability";
import { applyKitStock } from "@/modules/products/kits";
import { getStockDisplay } from "@/modules/inventory/movements";
import { SQL_TRANSLATE, searchTerms, termForms } from "./search";

/**
 * DTOs públicos do catálogo. O campo `priceCents` só é preenchido quando o
 * chamador passa `canSeePrices = true` (derivado da sessão no servidor).
 * Para visitantes, o preço NÃO sai do servidor — nem no HTML, nem no JSON.
 */
export interface ProductCard {
  id: string;
  slug: string;
  name: string;
  sku: string;
  sizeLabel: string | null;
  category: { slug: string; name: string };
  image: { url: string; alt: string } | null;
  availability: AvailabilityInfo;
  /** Texto de estoque para o cliente (segue a configuração do painel) */
  stockLabel: string;
  priceCents: number | null;
  /** variação principal (usada no botão "Adicionar" das recomendações) */
  variantId: string;
}

export interface CatalogFilters {
  q?: string;
  category?: string;
  size?: string;
  color?: string;
  opening?: OpeningType;
  availability?: "in_stock" | "made_to_order";
  sort?: "name" | "price_asc" | "price_desc";
  page?: number;
}

export const PAGE_SIZE = 12;

const cardInclude = {
  category: { select: { slug: true, name: true } },
  images: { orderBy: { position: "asc" }, take: 1 },
  variants: {
    where: { isActive: true },
    orderBy: { position: "asc" },
    include: { stock: true },
  },
} satisfies Prisma.ProductInclude;

type ProductWithCard = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

/**
 * Ids dos produtos que batem com a busca: TODAS as palavras precisam aparecer em algum lugar do produto —
 * nome, código, descrição, cor, material, cobertura, abertura, palavras-chave, categoria ou variações (SKU, cor, acabamento, medida).
 * Sem acento e sem diferença de maiúsculas ("aco" acha "Aço").
 */
async function searchProductIds(q: string): Promise<string[] | null> {
  const terms = searchTerms(q);
  if (!terms.length) return null;
  const { from, to } = SQL_TRANSLATE;
  // cada palavra: o texto do produto precisa conter ao menos uma das formas (singular/plural)
  const conds = terms.map((t) => Prisma.sql`txt LIKE ANY (${termForms(t).map((x) => `%${x}%`)}::text[])`);
  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT id FROM (
    SELECT p.id, translate(lower(concat_ws(' ', p.name, p.code, p.description, p.color, p."frameMaterial", p."coverFeatures", p."openingType"::text, p.tags, c.name, va.vt)), ${from}, ${to}) AS txt
    FROM "Product" p
    JOIN "Category" c ON c.id = p."categoryId"
    LEFT JOIN LATERAL (
      SELECT string_agg(concat_ws(' ', v.sku, v.name, v.color, v.finish, v."sizeLabel"), ' ') AS vt
      FROM "ProductVariant" v WHERE v."productId" = p.id AND v."isActive"
    ) va ON true
    WHERE p."deletedAt" IS NULL AND p."isActive"
    ) s WHERE ${Prisma.join(conds, " AND ")}`);
  return rows.map((r) => r.id);
}

async function buildWhere(f: CatalogFilters): Promise<Prisma.ProductWhereInput> {
  const and: Prisma.ProductWhereInput[] = [{ isActive: true, deletedAt: null, category: { isActive: true } }];
  if (f.q?.trim()) {
    const ids = await searchProductIds(f.q.trim());
    if (ids) and.push({ id: { in: ids } });
  }
  if (f.category) and.push({ category: { slug: f.category } });
  if (f.opening) and.push({ openingType: f.opening });
  if (f.size) and.push({ variants: { some: { isActive: true, sizeLabel: f.size } } });
  if (f.color) and.push({ variants: { some: { isActive: true, color: f.color } } });
  if (f.availability === "made_to_order") and.push({ variants: { some: { isActive: true, availability: "MADE_TO_ORDER" } } });
  if (f.availability === "in_stock") and.push({ variants: { some: { isActive: true, availability: "STOCK" } } });
  return { AND: and };
}

async function toCards(products: ProductWithCard[], canSeePrices: boolean): Promise<ProductCard[]> {
  const mainVariants = products.map((p) => p.variants[0]).filter(Boolean);
  await applyKitStock(mainVariants); // conjuntos: estoque calculado pelos itens
  const prices = canSeePrices ? await getUnitPrices(mainVariants.map((v) => v.id)) : new Map<string, number>();
  const display = await getStockDisplay();
  return products
    .filter((p) => p.variants.length > 0)
    .map((p) => {
      const v = p.variants[0];
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        sku: v.sku,
        sizeLabel: v.sizeLabel,
        category: p.category,
        image: p.images[0] ? { url: p.images[0].url, alt: p.images[0].alt } : null,
        availability: computeAvailability(v.availability, v.stock, v.leadTimeDays),
        stockLabel: availabilityLabel(computeAvailability(v.availability, v.stock, v.leadTimeDays), display),
        priceCents: canSeePrices ? prices.get(v.id) ?? null : null,
        variantId: v.id,
      };
    });
}

export async function listProducts(filters: CatalogFilters, canSeePrices: boolean) {
  const where = await buildWhere(filters);
  const page = Math.max(1, filters.page ?? 1);
  const sortByPrice = canSeePrices && (filters.sort === "price_asc" || filters.sort === "price_desc");

  if (sortByPrice) {
    // Catálogo B2B tem centenas (não milhões) de itens: ordenar em memória é
    // simples e correto. Se crescer, materializar preço vigente em coluna.
    const all = await db.product.findMany({ where, include: cardInclude });
    const cards = await toCards(all, true);
    const dir = filters.sort === "price_asc" ? 1 : -1;
    cards.sort((a, b) => ((a.priceCents ?? Infinity) - (b.priceCents ?? Infinity)) * dir);
    return { items: cards.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: cards.length, page, pageSize: PAGE_SIZE };
  }

  const [total, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({ where, include: cardInclude, orderBy: filters.sort === "name" ? { name: "asc" } : [{ category: { position: "asc" } }, { name: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  return { items: await toCards(products, canSeePrices), total, page, pageSize: PAGE_SIZE };
}

export async function listFeatured(canSeePrices: boolean) {
  const products = await db.product.findMany({
    where: { isActive: true, deletedAt: null, isFeatured: true },
    include: cardInclude,
    orderBy: { updatedAt: "desc" },
    take: 8,
  });
  return toCards(products, canSeePrices);
}

export async function listCategories() {
  return db.category.findMany({ where: { isActive: true }, orderBy: { position: "asc" } });
}

/** Valores existentes para popular os filtros (nada inventado). */
export async function getFacets() {
  const variants = await db.productVariant.findMany({
    where: { isActive: true, product: { isActive: true, deletedAt: null } },
    select: { sizeLabel: true, color: true, product: { select: { openingType: true } } },
  });
  const uniq = <T,>(xs: (T | null | undefined)[]) => [...new Set(xs.filter((x): x is T => x != null))].sort();
  return {
    sizes: uniq(variants.map((v) => v.sizeLabel)),
    colors: uniq(variants.map((v) => v.color)),
    openings: uniq(variants.map((v) => v.product.openingType)),
  };
}

export async function getProductBySlug(slug: string, canSeePrices: boolean) {
  const product = await db.product.findFirst({
    where: { slug, isActive: true, deletedAt: null, category: { isActive: true } },
    include: {
      category: true,
      packages: { orderBy: { position: "asc" } },
      images: { orderBy: { position: "asc" } },
      variants: {
        where: { isActive: true },
        orderBy: { position: "asc" },
        include: { stock: true, packages: true },
      },
    },
  });
  if (!product) return null;
  const kits = await applyKitStock(product.variants); // conjuntos: estoque calculado pelos itens
  const vids = product.variants.map((v) => v.id);
  const [prices, volume] = canSeePrices ? await Promise.all([getUnitPrices(vids), getVolumePrices(vids)]) : [new Map<string, number>(), new Map<string, number>()];
  const display = await getStockDisplay();

  const variants = product.variants.map((v) => ({
    id: v.id,
    sku: v.sku,
    name: v.name,
    color: v.color,
    finish: v.finish,
    sizeLabel: v.sizeLabel,
    saleUnit: v.saleUnit,
    availability: computeAvailability(v.availability, v.stock, v.leadTimeDays),
    stockLabel: availabilityLabel(computeAvailability(v.availability, v.stock, v.leadTimeDays), display),
    priceCents: canSeePrices ? prices.get(v.id) ?? null : null,
    // desconto por quantidade (a partir de VOLUME_MIN_QTY unidades); só quando menor que o preço normal
    volumePriceCents: canSeePrices && volume.get(v.id) != null && prices.get(v.id) != null && volume.get(v.id)! < prices.get(v.id)! ? volume.get(v.id)! : null,
    packages: (v.packages.length ? v.packages : product.packages.map((p) => ({ ...p, weightG: p.weightG ?? 0 }))).map((p) => ({ label: p.label, lengthMm: p.lengthMm, widthMm: p.widthMm, heightMm: p.heightMm, weightG: p.weightG, quantity: p.quantity })),
    imageIds: product.images.filter((i) => i.variantId === v.id).map((i) => i.id),
  }));

  // conjunto: o que vem dentro (com link para cada item) e quanto custaria comprar separado
  const comps = product.variants[0] ? kits.get(product.variants[0].id) : undefined;
  let kit: null | { items: { name: string; quantity: number; slug: string | null; image: { url: string; alt: string } | null }[]; separateCents: number | null } = null;
  if (comps) {
    const cp = canSeePrices ? await getUnitPrices(comps.map((c) => c.variantId)) : new Map<string, number>();
    const separate = canSeePrices && comps.every((c) => cp.get(c.variantId) != null) ? comps.reduce((a, c) => a + cp.get(c.variantId)! * c.quantity, 0) : null;
    kit = { items: comps.map((c) => ({ name: c.variantName && !c.productName.toLowerCase().includes(c.variantName.toLowerCase()) ? `${c.productName} · ${c.variantName}` : c.productName, quantity: c.quantity, slug: c.visible ? c.slug : null, image: c.image })), separateCents: separate };
  }

  // Campos internos (custo, observações, código interno) NUNCA saem para a loja
  const { category, images, packages: _pk, costFinalCents: _c, costUpdatedAt: _cu, internalNotes: _n, ...rest } = product;
  return {
    ...rest,
    kit,
    category: { slug: category.slug, name: category.name },
    images: images.map((i) => ({ id: i.id, url: i.url, alt: i.alt, variantId: i.variantId })),
    variants,
  };
}

export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProductBySlug>>>;

export async function listRelated(productId: string, categoryId: string, canSeePrices: boolean) {
  const products = await db.product.findMany({
    where: { isActive: true, deletedAt: null, id: { not: productId }, categoryId, category: { isActive: true } },
    include: cardInclude,
    take: 4,
  });
  return toCards(products, canSeePrices);
}

const visible = { isActive: true, deletedAt: null, category: { isActive: true } } satisfies Prisma.ProductWhereInput;

/**
 * Itens compatíveis cadastrados no painel, nos dois sentidos:
 * no ombrelone aparecem a base e a capa; na base aparecem os ombrelones em que ela serve.
 * Os escolhidos para o próprio produto vêm primeiro, na ordem definida.
 */
export async function listCompatible(productIds: string[], canSeePrices: boolean, opts: { exclude?: string[]; take?: number } = {}) {
  if (!productIds.length) return [];
  const links = await db.productCompatible.findMany({
    where: { OR: [{ productId: { in: productIds } }, { compatibleId: { in: productIds } }] },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
  const skip = new Set([...productIds, ...(opts.exclude ?? [])]);
  const ordered: string[] = [];
  const push = (id: string) => { if (!skip.has(id) && !ordered.includes(id)) ordered.push(id); };
  links.filter((l) => productIds.includes(l.productId)).forEach((l) => push(l.compatibleId));
  links.filter((l) => productIds.includes(l.compatibleId)).forEach((l) => push(l.productId));
  const ids = ordered.slice(0, opts.take ?? 8);
  if (!ids.length) return [];
  const products = await db.product.findMany({ where: { ...visible, id: { in: ids } }, include: cardInclude });
  const cards = await toCards(products, canSeePrices);
  return cards.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

/** Formato enxuto para a lista de compatíveis (sem dados internos). */
export function toCompatItem(c: ProductCard) {
  return { id: c.id, slug: c.slug, name: c.name, category: { name: c.category.name }, image: c.image, priceCents: c.priceCents, variantId: c.variantId, orderable: c.availability.state === "in_stock" || c.availability.state === "made_to_order" };
}
