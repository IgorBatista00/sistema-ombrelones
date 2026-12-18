import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { formatBRL as brl } from "@/lib/money";
import { AppError } from "@/lib/errors";
import { DEFAULT_STOCK_DISPLAY, MOVEMENT_REASONS, allocatePurchase, costVariationBps, newAverageCost, planMovement, reverseAverageCost, type StockDisplay } from "./movements-rules";

export const movementSchema = z.object({
  variantId: z.string().min(1),
  type: z.enum(["ENTRADA", "SAIDA", "AJUSTE"]),
  quantity: z.coerce.number().int("Use números inteiros").min(0),
  reason: z.string().min(1, "Escolha o motivo"),
  notes: z.string().trim().max(300).optional().nullable(),
  reference: z.string().trim().max(60).optional().nullable(),
}).refine((v) => MOVEMENT_REASONS[v.type].includes(v.reason), { message: "Motivo inválido para o tipo", path: ["reason"] });

/**
 * Movimentação manual. A linha de saldo é travada (SELECT … FOR UPDATE) para que
 * uma reserva de pedido simultânea não produza saldo negativo nem venda duplicada.
 */
export async function registerMovement(actorId: string, raw: unknown) {
  const r = movementSchema.safeParse(raw);
  if (!r.success) throw new AppError("VALIDATION", r.error.issues[0]?.message ?? "Dados inválidos.", 422);
  const m = r.data;
  return db.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUnique({ where: { id: m.variantId }, select: { id: true, sku: true, availability: true } });
    if (!variant) throw new AppError("NOT_FOUND", "SKU não encontrado.", 404);
    if (variant.availability === "MADE_TO_ORDER") throw new AppError("MTO", "Produto sob encomenda não controla saldo.", 409);
    await tx.stockLevel.upsert({ where: { variantId: m.variantId }, update: {}, create: { variantId: m.variantId } });
    const [cur] = await tx.$queryRaw<{ onHand: number; reserved: number; avgCostCents: number | null }[]>`SELECT "onHand", "reserved", "avgCostCents" FROM "StockLevel" WHERE "variantId" = ${m.variantId} FOR UPDATE`;
    const plan = planMovement(cur, m.type, m.quantity);
    if (!plan.ok) throw new AppError("STOCK_RULE", plan.error, 409);
    await tx.stockLevel.update({ where: { variantId: m.variantId }, data: { onHand: plan.after, version: { increment: 1 } } });
    const mov = await tx.stockMovement.create({
      data: { variantId: m.variantId, type: m.type, delta: plan.delta, balanceAfter: plan.after, unitCostCents: cur.avgCostCents, reason: m.reason, notes: m.notes || null, reference: m.reference || null, actorId },
    });
    await tx.auditLog.create({ data: { actorId, action: `stock.${m.type.toLowerCase()}`, entity: "ProductVariant", entityId: m.variantId, before: cur as unknown as Prisma.InputJsonValue, after: { onHand: plan.after, movementId: mov.id } } });
    return { sku: variant.sku, onHand: plan.after, available: Math.max(0, plan.after - cur.reserved) };
  });
}

export async function setMinQty(actorId: string, variantId: string, minQty: number) {
  if (!Number.isInteger(minQty) || minQty < 0 || minQty > 1_000_000) throw new AppError("VALIDATION", "Mínimo inválido.", 422);
  await db.stockLevel.upsert({ where: { variantId }, update: { minQty }, create: { variantId, minQty } });
  await db.auditLog.create({ data: { actorId, action: "stock.min", entity: "ProductVariant", entityId: variantId, after: { minQty } } });
}

/** Configuração de exibição do estoque na loja (Setting "store"). */
export const getStockDisplay = cache(async (): Promise<StockDisplay> => {
  const s = await db.setting.findUnique({ where: { key: "store" } }).catch(() => null);
  const v = (s?.value ?? {}) as Partial<StockDisplay>;
  return {
    mode: v.mode === "faixa" || v.mode === "simples" ? v.mode : DEFAULT_STOCK_DISPLAY.mode,
    lowThreshold: Number.isInteger(v.lowThreshold) && v.lowThreshold! >= 0 ? v.lowThreshold! : DEFAULT_STOCK_DISPLAY.lowThreshold,
  };
});

// =====================================================================
// Entrada de compra (nota fiscal) → custo médio ponderado móvel
// =====================================================================
const centsIn = z.union([z.string(), z.number()]).transform((v) => {
  if (typeof v === "number") return Math.round(v * 100);
  const s = v.trim().replace(/[R$\s]/g, "");
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s || 0);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}).refine((v) => Number.isFinite(v) && v >= 0, "Valor inválido");
const pctIn = z.union([z.string(), z.number()]).transform((v) => Math.round(Number(String(v ?? "0").replace("%", "").replace(",", ".") || 0) * 100))
  .refine((v) => Number.isFinite(v) && v >= 0 && v <= 10_000, "IPI inválido");

export const purchaseSchema = z.object({
  supplierId: z.string().min(1, "Escolha o fornecedor"),
  invoiceNumber: z.string().trim().min(1, "Informe o número da nota fiscal").max(40),
  issuedAt: z.coerce.date(),
  freight: centsIn.default(0),
  other: centsIn.default(0),
  notes: z.string().trim().max(300).optional().nullable(),
  items: z.array(z.object({
    variantId: z.string().min(1, "Escolha o produto"),
    quantity: z.coerce.number().int("Quantidade inteira").min(1, "Quantidade maior que zero"),
    unitCost: centsIn.refine((v) => v > 0, "Custo unitário maior que zero"),
    ipi: pctIn.default(0),
  })).min(1, "Adicione ao menos um item").max(100),
}).refine((v) => new Set(v.items.map((i) => i.variantId)).size === v.items.length, { message: "O mesmo produto aparece duas vezes na nota.", path: ["items"] });

export async function registerPurchase(actorId: string, raw: unknown) {
  const r = purchaseSchema.safeParse(raw);
  if (!r.success) throw new AppError("VALIDATION", r.error.issues[0]?.message ?? "Dados inválidos.", 422);
  const p = r.data;
  const supplier = await db.supplier.findUnique({ where: { id: p.supplierId }, select: { id: true, legalName: true, tradeName: true } });
  if (!supplier) throw new AppError("VALIDATION", "Fornecedor não encontrado.", 422);
  const dup = await db.purchase.findUnique({ where: { supplierId_invoiceNumber: { supplierId: p.supplierId, invoiceNumber: p.invoiceNumber } } });
  if (dup) throw new AppError("DUPLICATE_INVOICE", `A nota ${p.invoiceNumber} deste fornecedor já foi lançada.`, 409);

  const lines = allocatePurchase(p.items.map((i) => ({ quantity: i.quantity, unitCostCents: i.unitCost, ipiBps: i.ipi })), p.freight, p.other);
  const totalCents = lines.reduce((a, l) => a + l.gross, 0) + p.freight + p.other;
  const supplierName = supplier.tradeName ?? supplier.legalName;

  return db.$transaction(async (tx) => {
    const purchase = await tx.purchase.create({ data: { supplierId: p.supplierId, invoiceNumber: p.invoiceNumber, issuedAt: p.issuedAt, freightCents: p.freight, otherCents: p.other, totalCents, notes: p.notes || null, createdById: actorId } });
    const results = [];
    for (const [i, it] of p.items.entries()) {
      const l = lines[i];
      const variant = await tx.productVariant.findUnique({ where: { id: it.variantId }, select: { id: true, sku: true, availability: true, product: { select: { costFinalCents: true } } } });
      if (!variant) throw new AppError("NOT_FOUND", "Produto da nota não encontrado.", 404);
      await tx.stockLevel.upsert({ where: { variantId: it.variantId }, update: {}, create: { variantId: it.variantId } });
      const [cur] = await tx.$queryRaw<{ onHand: number; avgCostCents: number | null }[]>`SELECT "onHand", "avgCostCents" FROM "StockLevel" WHERE "variantId" = ${it.variantId} FOR UPDATE`;
      // saldo existente sem médio conhecido: parte do custo do cadastro
      const avgBefore = cur.avgCostCents ?? (cur.onHand > 0 ? variant.product.costFinalCents : null);
      const avgAfter = newAverageCost(cur.onHand, avgBefore, it.quantity, l.unitTotalCents);
      const onHand = cur.onHand + it.quantity;
      await tx.stockLevel.update({ where: { variantId: it.variantId }, data: { onHand, avgCostCents: avgAfter, lastCostCents: l.unitTotalCents, version: { increment: 1 } } });
      await tx.purchaseItem.create({ data: { purchaseId: purchase.id, variantId: it.variantId, quantity: it.quantity, unitCostCents: it.unitCost, ipiBps: it.ipi, allocatedCents: l.allocatedCents, unitTotalCents: l.unitTotalCents, stockBefore: cur.onHand, avgBeforeCents: avgBefore, avgAfterCents: avgAfter } });
      await tx.stockMovement.create({ data: { variantId: it.variantId, type: "ENTRADA", delta: it.quantity, balanceAfter: onHand, unitCostCents: l.unitTotalCents, reason: `Compra · ${supplierName}`, reference: `NF ${p.invoiceNumber}`, notes: `Custo ${brl(l.unitTotalCents)}/un · médio ${avgBefore == null ? "—" : brl(avgBefore)} → ${brl(avgAfter)}`, actorId } });
      results.push({ sku: variant.sku, avgBefore, avgAfter, unitTotal: l.unitTotalCents, variationBps: costVariationBps(l.unitTotalCents, avgBefore) });
    }
    await tx.auditLog.create({ data: { actorId, action: "stock.purchase", entity: "Purchase", entityId: purchase.id, after: { invoice: p.invoiceNumber, totalCents, items: results } as unknown as Prisma.InputJsonValue } });
    return { id: purchase.id, totalCents, items: results };
  });
}

/**
 * Alterar uma compra já lançada: estorna o efeito da nota antiga (saldo e custo médio) e lança de novo com os dados corrigidos.
 * Tudo numa transação; cada produto ganha os movimentos "estorno" e "entrada corrigida" no histórico do estoque.
 */
export async function updatePurchase(actorId: string, id: string, raw: unknown) {
  const r = purchaseSchema.safeParse(raw);
  if (!r.success) throw new AppError("VALIDATION", r.error.issues[0]?.message ?? "Dados inválidos.", 422);
  const p = r.data;
  const old = await db.purchase.findUnique({ where: { id }, include: { items: true } });
  if (!old) throw new AppError("NOT_FOUND", "Compra não encontrada.", 404);
  const supplier = await db.supplier.findUnique({ where: { id: p.supplierId }, select: { id: true, legalName: true, tradeName: true } });
  if (!supplier) throw new AppError("VALIDATION", "Fornecedor não encontrado.", 422);
  if (p.supplierId !== old.supplierId || p.invoiceNumber !== old.invoiceNumber) {
    const dup = await db.purchase.findUnique({ where: { supplierId_invoiceNumber: { supplierId: p.supplierId, invoiceNumber: p.invoiceNumber } } });
    if (dup && dup.id !== id) throw new AppError("DUPLICATE_INVOICE", `A nota ${p.invoiceNumber} deste fornecedor já foi lançada.`, 409);
  }
  const lines = allocatePurchase(p.items.map((i) => ({ quantity: i.quantity, unitCostCents: i.unitCost, ipiBps: i.ipi })), p.freight, p.other);
  const totalCents = lines.reduce((a, l) => a + l.gross, 0) + p.freight + p.other;
  const supplierName = supplier.tradeName ?? supplier.legalName;
  const ref = `NF ${p.invoiceNumber}`;

  return db.$transaction(async (tx) => {
    // 1) estorno da nota como estava
    for (const it of old.items) {
      await tx.stockLevel.upsert({ where: { variantId: it.variantId }, update: {}, create: { variantId: it.variantId } });
      const [cur] = await tx.$queryRaw<{ onHand: number; avgCostCents: number | null }[]>`SELECT "onHand", "avgCostCents" FROM "StockLevel" WHERE "variantId" = ${it.variantId} FOR UPDATE`;
      const back = reverseAverageCost(cur.onHand, cur.avgCostCents, it.quantity, it.unitTotalCents, it.avgBeforeCents);
      await tx.stockLevel.update({ where: { variantId: it.variantId }, data: { onHand: back.stock, avgCostCents: back.avgCents, version: { increment: 1 } } });
      await tx.stockMovement.create({ data: { variantId: it.variantId, type: "AJUSTE", delta: -it.quantity, balanceAfter: back.stock, unitCostCents: it.unitTotalCents, reason: `Correção de compra · estorno`, reference: `NF ${old.invoiceNumber}`, notes: `Compra alterada: estorno de ${it.quantity} un. · médio ${cur.avgCostCents == null ? "—" : brl(cur.avgCostCents)} → ${back.avgCents == null ? "—" : brl(back.avgCents)}`, actorId } });
    }
    await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
    await tx.purchase.update({ where: { id }, data: { supplierId: p.supplierId, invoiceNumber: p.invoiceNumber, issuedAt: p.issuedAt, freightCents: p.freight, otherCents: p.other, totalCents, notes: p.notes || null } });
    // 2) lança de novo com os dados corrigidos
    const results = [];
    for (const [i, it] of p.items.entries()) {
      const l = lines[i];
      const variant = await tx.productVariant.findUnique({ where: { id: it.variantId }, select: { id: true, sku: true, product: { select: { costFinalCents: true } } } });
      if (!variant) throw new AppError("NOT_FOUND", "Produto da nota não encontrado.", 404);
      await tx.stockLevel.upsert({ where: { variantId: it.variantId }, update: {}, create: { variantId: it.variantId } });
      const [cur] = await tx.$queryRaw<{ onHand: number; avgCostCents: number | null }[]>`SELECT "onHand", "avgCostCents" FROM "StockLevel" WHERE "variantId" = ${it.variantId} FOR UPDATE`;
      const avgBefore = cur.avgCostCents ?? (cur.onHand > 0 ? variant.product.costFinalCents : null);
      const avgAfter = newAverageCost(Math.max(0, cur.onHand), avgBefore, it.quantity, l.unitTotalCents);
      const onHand = cur.onHand + it.quantity;
      await tx.stockLevel.update({ where: { variantId: it.variantId }, data: { onHand, avgCostCents: avgAfter, lastCostCents: l.unitTotalCents, version: { increment: 1 } } });
      await tx.purchaseItem.create({ data: { purchaseId: id, variantId: it.variantId, quantity: it.quantity, unitCostCents: it.unitCost, ipiBps: it.ipi, allocatedCents: l.allocatedCents, unitTotalCents: l.unitTotalCents, stockBefore: cur.onHand, avgBeforeCents: avgBefore, avgAfterCents: avgAfter } });
      await tx.stockMovement.create({ data: { variantId: it.variantId, type: "ENTRADA", delta: it.quantity, balanceAfter: onHand, unitCostCents: l.unitTotalCents, reason: `Compra corrigida · ${supplierName}`, reference: ref, notes: `Custo ${brl(l.unitTotalCents)}/un · médio ${avgBefore == null ? "—" : brl(avgBefore)} → ${brl(avgAfter)}`, actorId } });
      results.push({ sku: variant.sku, avgBefore, avgAfter, unitTotal: l.unitTotalCents, variationBps: costVariationBps(l.unitTotalCents, avgBefore) });
    }
    // 3) nenhum produto pode ficar com saldo negativo (unidades da nota já vendidas)
    const touched = [...new Set([...old.items.map((i) => i.variantId), ...p.items.map((i) => i.variantId)])];
    const neg = await tx.stockLevel.findMany({ where: { variantId: { in: touched }, onHand: { lt: 0 } }, select: { onHand: true, variant: { select: { sku: true } } } });
    if (neg.length) throw new AppError("NEGATIVE_STOCK", `Não dá para reduzir: ${neg.map((n) => `${n.variant.sku} ficaria com ${n.onHand} un.`).join("; ")} (essas unidades já saíram do estoque). Ajuste a quantidade.`, 409);
    await tx.auditLog.create({ data: { actorId, action: "stock.purchase.update", entity: "Purchase", entityId: id,
      before: { invoice: old.invoiceNumber, supplierId: old.supplierId, totalCents: old.totalCents, items: old.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity, unitCostCents: i.unitCostCents, ipiBps: i.ipiBps })) } as unknown as Prisma.InputJsonValue,
      after: { invoice: p.invoiceNumber, totalCents, items: results } as unknown as Prisma.InputJsonValue } });
    return { id, totalCents, items: results };
  }, { timeout: 30_000 });
}

// =====================================================================
// Desfazer uma movimentação (botão "Desfazer" no histórico)
// =====================================================================
const MANUAL = new Set(["ENTRADA", "SAIDA", "AJUSTE"]);
export const SUPERSEDED = "Esta compra foi alterada depois: desfaça pela entrada corrigida ou altere a compra.";
export const isPurchaseMove = (m: { type: string; reason: string; reference: string | null }) => m.type === "ENTRADA" && /^Compra( corrigida)? · /.test(m.reason) && !!m.reference?.startsWith("NF ");

/** Por que uma movimentação não pode ser desfeita (null = pode). Vendas e estornos têm caminho próprio. */
export function undoBlock(m: { type: string; reason: string; reversedAt: Date | null; reversalOfId: string | null }) {
  if (m.reversedAt) return "Já desfeita.";
  if (m.reversalOfId) return "É o desfazimento de outra movimentação.";
  if (!MANUAL.has(m.type)) return "Saída por venda: cancele o pedido ou a venda para devolver ao estoque.";
  if (m.reason.startsWith("Correção de compra")) return "Faz parte da alteração de uma compra: altere a compra de novo.";
  return null;
}

/**
 * Desfaz uma movimentação lançando o movimento contrário (o original fica no histórico, marcado como desfeito).
 * Entrada de compra: retira as unidades, volta o custo médio de antes da nota e tira o produto da compra
 * (a compra some se ficar sem itens).
 */
export async function undoMovement(actorId: string, movementId: string) {
  return db.$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "StockMovement" WHERE id = ${movementId} FOR UPDATE`;
    const m = locked && await tx.stockMovement.findUnique({ where: { id: movementId } });
    if (!m) throw new AppError("NOT_FOUND", "Movimentação não encontrada.", 404);
    const block = undoBlock(m) ?? (isPurchaseMove(m) && await tx.stockMovement.count({ where: { variantId: m.variantId, reference: m.reference, reason: { startsWith: "Correção de compra" }, createdAt: { gt: m.createdAt } } }) ? SUPERSEDED : null);
    if (block) throw new AppError("UNDO_BLOCKED", block, 409);
    await tx.stockLevel.upsert({ where: { variantId: m.variantId }, update: {}, create: { variantId: m.variantId } });
    const [cur] = await tx.$queryRaw<{ onHand: number; reserved: number; avgCostCents: number | null }[]>`SELECT "onHand", "reserved", "avgCostCents" FROM "StockLevel" WHERE "variantId" = ${m.variantId} FOR UPDATE`;
    const after = cur.onHand - m.delta;
    if (after < 0) throw new AppError("NEGATIVE_STOCK", `Não dá para desfazer: o saldo físico é ${cur.onHand} e ficaria ${after} (essas unidades já saíram do estoque).`, 409);
    if (m.delta > 0 && after < cur.reserved) throw new AppError("RESERVED", `Não dá para desfazer: ${cur.reserved} un. estão reservadas para pedidos e o saldo ficaria ${after}.`, 409);

    let avg = cur.avgCostCents;
    let note = "";
    if (isPurchaseMove(m)) {
      const invoice = m.reference!.slice(3);
      const item = await tx.purchaseItem.findFirst({ where: { variantId: m.variantId, quantity: m.delta, purchase: { invoiceNumber: invoice } }, include: { purchase: { include: { items: { select: { id: true } } } } }, orderBy: { purchase: { createdAt: "desc" } } });
      if (item) {
        const back = reverseAverageCost(cur.onHand, cur.avgCostCents, item.quantity, item.unitTotalCents, item.avgBeforeCents);
        avg = back.avgCents;
        await tx.purchaseItem.delete({ where: { id: item.id } });
        if (item.purchase.items.length <= 1) { await tx.purchase.delete({ where: { id: item.purchaseId } }); note = ` · compra NF ${invoice} excluída (não tinha outros produtos)`; }
        else {
          const gross = (item.unitCostCents + Math.round((item.unitCostCents * item.ipiBps) / 10_000)) * item.quantity;
          await tx.purchase.update({ where: { id: item.purchaseId }, data: { totalCents: { decrement: gross } } });
          note = ` · produto retirado da compra NF ${invoice}`;
        }
        const last = await tx.purchaseItem.findFirst({ where: { variantId: m.variantId }, orderBy: { purchase: { issuedAt: "desc" } }, select: { unitTotalCents: true } });
        await tx.stockLevel.update({ where: { variantId: m.variantId }, data: { lastCostCents: last?.unitTotalCents ?? null } });
        note = `médio ${cur.avgCostCents == null ? "—" : brl(cur.avgCostCents)} → ${avg == null ? "—" : brl(avg)}${note}`;
      }
    }
    await tx.stockLevel.update({ where: { variantId: m.variantId }, data: { onHand: after, avgCostCents: avg, version: { increment: 1 } } });
    const when = m.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
    const rev = await tx.stockMovement.create({ data: {
      variantId: m.variantId, type: "AJUSTE", delta: -m.delta, balanceAfter: after, unitCostCents: m.unitCostCents, reversalOfId: m.id, actorId,
      reason: `Desfeito: ${m.reason}`, reference: m.reference, notes: `Movimento de ${when} (${m.delta > 0 ? "+" : ""}${m.delta}) desfeito${note ? ` · ${note}` : ""}`,
    } });
    await tx.stockMovement.update({ where: { id: m.id }, data: { reversedAt: new Date(), reversedById: actorId } });
    await tx.auditLog.create({ data: { actorId, action: "stock.undo", entity: "StockMovement", entityId: m.id, before: { onHand: cur.onHand, avgCostCents: cur.avgCostCents }, after: { onHand: after, avgCostCents: avg, reversalId: rev.id } } });
    return { onHand: after, delta: -m.delta };
  }, { timeout: 30_000 });
}
