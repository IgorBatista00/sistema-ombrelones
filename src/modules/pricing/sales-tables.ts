import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { simulatorRows } from "./simulator";
import { getIpiMap } from "./kits";

/** Valor para o cliente = venda + IPI do item (mesma conta do PDF da Lojista Tabela). */
export const tableTotal = (priceCents: number, ipiBps: number) => priceCents + Math.round((priceCents * ipiBps) / 10_000);

export async function listSalesTables() {
  const [tables, users] = await Promise.all([
    db.salesTable.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { items: true } } } }),
    db.adminUser.findMany({ where: { salesTableId: { not: null } }, select: { salesTableId: true, user: { select: { name: true, isActive: true } } } }),
  ]);
  return tables.map((t) => ({ id: t.id, name: t.name, notes: t.notes, items: t._count.items, updatedAt: t.updatedAt, users: users.filter((u) => u.salesTableId === t.id).map((u) => u.user.name) }));
}

/** Dados do editor: todos os produtos (variações ativas) com o valor e o IPI da tabela, quando houver. */
export async function salesTableEditor(id: string | null) {
  const [table, { rows, categories }, ipi, descs, users] = await Promise.all([
    id ? db.salesTable.findUnique({ where: { id }, include: { items: true } }) : null,
    simulatorRows(), getIpiMap(),
    db.product.findMany({ where: { deletedAt: null }, select: { id: true, description: true } }),
    db.adminUser.findMany({ where: { level: { not: "ADM" }, user: { isActive: true } }, select: { userId: true, level: true, salesTableId: true, user: { select: { name: true } } } }),
  ]);
  if (id && !table) throw new AppError("NOT_FOUND", "Tabela não encontrada.", 404);
  const desc = new Map(descs.map((d) => [d.id, d.description]));
  const item = new Map((table?.items ?? []).map((i) => [i.variantId, i]));
  return {
    table: table ? { id: table.id, name: table.name, notes: table.notes ?? "" } : null,
    categories,
    rows: rows.map((r) => {
      const it = item.get(r.id);
      return { variantId: r.id, productId: r.productId, code: r.code, sku: r.sku, name: r.name, variant: r.variant, category: r.category, image: r.image, description: desc.get(r.productId) ?? null,
        sitePriceCents: r.sitePriceCents, priceCents: it?.priceCents ?? null, ipiPct: it ? it.ipiBps / 100 : ipi[r.productId] ?? 0 };
    }),
    users: users.map((u) => ({ id: u.userId, name: u.user.name, level: u.level, tableId: u.salesTableId })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
  };
}

const saveSchema = z.object({
  id: z.string().nullable().optional(),
  name: z.string().trim().min(2, "Dê um nome para a tabela.").max(80),
  notes: z.string().trim().max(300).optional().nullable().transform((v) => v || null),
  items: z.array(z.object({ variantId: z.string().min(1), priceCents: z.number().int().min(1).max(1_000_000_000), ipiPct: z.number().min(0).max(100) })).max(5000),
  userIds: z.array(z.string()).max(200),
});

export async function saveSalesTable(actorId: string, raw: unknown) {
  const p = saveSchema.safeParse(raw);
  if (!p.success) throw new AppError("VALIDATION", p.error.issues[0]?.message ?? "Dados inválidos.", 422);
  const f = p.data;
  if (!f.items.length) throw new AppError("VALIDATION", "Coloque o valor de venda de pelo menos um produto.", 422);
  const valid = new Set((await db.productVariant.findMany({ where: { id: { in: f.items.map((i) => i.variantId) } }, select: { id: true } })).map((v) => v.id));
  const items = f.items.filter((i) => valid.has(i.variantId));
  const admins = await db.adminUser.findMany({ where: { userId: { in: f.userIds }, level: { not: "ADM" } }, select: { userId: true } });
  return db.$transaction(async (tx) => {
    const t = f.id
      ? await tx.salesTable.update({ where: { id: f.id }, data: { name: f.name, notes: f.notes } }).catch(() => { throw new AppError("NOT_FOUND", "Tabela não encontrada.", 404); })
      : await tx.salesTable.create({ data: { name: f.name, notes: f.notes, createdById: actorId } });
    await tx.salesTableItem.deleteMany({ where: { tableId: t.id } });
    await tx.salesTableItem.createMany({ data: items.map((i) => ({ tableId: t.id, variantId: i.variantId, priceCents: i.priceCents, ipiBps: Math.round(i.ipiPct * 100) })) });
    // quem foi desmarcado sai da tabela; quem foi marcado passa a usar só esta (uma tabela por usuário)
    await tx.adminUser.updateMany({ where: { salesTableId: t.id, userId: { notIn: admins.map((a) => a.userId) } }, data: { salesTableId: null } });
    if (admins.length) await tx.adminUser.updateMany({ where: { userId: { in: admins.map((a) => a.userId) } }, data: { salesTableId: t.id } });
    await tx.auditLog.create({ data: { actorId, action: f.id ? "sales_table.update" : "sales_table.create", entity: "SalesTable", entityId: t.id, after: { name: f.name, items: items.length, users: admins.map((a) => a.userId) } } });
    return { id: t.id, items: items.length };
  });
}

export async function deleteSalesTable(actorId: string, id: string) {
  await db.$transaction(async (tx) => {
    await tx.adminUser.updateMany({ where: { salesTableId: id }, data: { salesTableId: null } });
    const t = await tx.salesTable.delete({ where: { id } }).catch(() => { throw new AppError("NOT_FOUND", "Tabela não encontrada.", 404); });
    await tx.auditLog.create({ data: { actorId, action: "sales_table.delete", entity: "SalesTable", entityId: id, before: { name: t.name } } });
  });
}

/** Preços da tabela do usuário por variação (valor para o cliente, com IPI). null = sem tabela (preço normal). */
export async function tablePricesFor(salesTableId: string | null | undefined) {
  if (!salesTableId) return null;
  const items = await db.salesTableItem.findMany({ where: { tableId: salesTableId } });
  return new Map(items.map((i) => [i.variantId, tableTotal(i.priceCents, i.ipiBps)]));
}
