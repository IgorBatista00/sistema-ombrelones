import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { accountSchema, balanceSchema, newAccountSchema } from "./cash-rules";

const parse = <T,>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, raw: unknown) => {
  const r = schema.safeParse(raw);
  if (!r.success) throw new AppError("VALIDATION", r.error.issues[0]?.message ?? "Dados inválidos.", 422);
  return r.data;
};

export async function cashOverview() {
  const accounts = await db.bankAccount.findMany({ orderBy: [{ active: "desc" }, { position: "asc" }, { createdAt: "asc" }], include: { history: { orderBy: { createdAt: "desc" }, take: 12 } } });
  const users = await db.user.findMany({ where: { id: { in: [...new Set(accounts.flatMap((a) => a.history.map((h) => h.actorId)).filter(Boolean) as string[])] } }, select: { id: true, name: true } });
  const active = accounts.filter((a) => a.active);
  return {
    totalCents: active.reduce((s, a) => s + a.balanceCents, 0),
    oldest: active.length ? active.reduce((o, a) => (a.balanceAt < o ? a.balanceAt : o), active[0].balanceAt) : null,
    accounts: accounts.map((a) => ({ ...a, history: a.history.map((h) => ({ ...h, actor: h.actorId ? users.find((u) => u.id === h.actorId)?.name ?? "—" : "—" })) })),
  };
}

export async function createAccount(actorId: string, raw: unknown) {
  const d = parse(newAccountSchema, raw);
  const pos = await db.bankAccount.aggregate({ _max: { position: true } });
  const { balance, ...data } = d;
  const a = await db.bankAccount.create({ data: { ...data, balanceCents: balance, position: (pos._max.position ?? 0) + 1, history: { create: { balanceCents: balance, note: "Saldo inicial", actorId } } } });
  await db.auditLog.create({ data: { actorId, action: "cash.account.create", entity: "BankAccount", entityId: a.id, after: { name: a.name, balanceCents: balance } } });
  return a;
}

export async function updateAccount(actorId: string, id: string, raw: unknown) {
  const d = parse(accountSchema, raw);
  const a = await db.bankAccount.update({ where: { id }, data: d }).catch(() => { throw new AppError("NOT_FOUND", "Conta não encontrada.", 404); });
  await db.auditLog.create({ data: { actorId, action: "cash.account.update", entity: "BankAccount", entityId: id, after: d } });
  return a;
}

export async function setBalance(actorId: string, id: string, raw: unknown) {
  const d = parse(balanceSchema, raw);
  return db.$transaction(async (tx) => {
    const old = await tx.bankAccount.findUnique({ where: { id } });
    if (!old) throw new AppError("NOT_FOUND", "Conta não encontrada.", 404);
    const now = new Date();
    await tx.bankAccount.update({ where: { id }, data: { balanceCents: d.balance, balanceAt: now } });
    await tx.bankBalance.create({ data: { accountId: id, balanceCents: d.balance, note: d.note, actorId, createdAt: now } });
    await tx.auditLog.create({ data: { actorId, action: "cash.balance", entity: "BankAccount", entityId: id, before: { balanceCents: old.balanceCents }, after: { balanceCents: d.balance } } });
    return { before: old.balanceCents, after: d.balance };
  });
}

export async function setAccountActive(actorId: string, id: string, active: boolean) {
  await db.bankAccount.update({ where: { id }, data: { active } });
  await db.auditLog.create({ data: { actorId, action: active ? "cash.account.restore" : "cash.account.archive", entity: "BankAccount", entityId: id } });
}

/** Exclui de vez (só contas arquivadas), com todo o histórico de saldos. */
export async function deleteAccount(actorId: string, id: string) {
  const a = await db.bankAccount.findUnique({ where: { id } });
  if (!a) throw new AppError("NOT_FOUND", "Conta não encontrada.", 404);
  if (a.active) throw new AppError("ACTIVE", "Arquive a conta antes de excluir.", 409);
  await db.bankAccount.delete({ where: { id } });
  await db.auditLog.create({ data: { actorId, action: "cash.account.delete", entity: "BankAccount", entityId: id, before: { name: a.name, balanceCents: a.balanceCents } } });
}
