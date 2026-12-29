import "server-only";
import { db } from "@/lib/db";

/** Metas mensais do Painel (Setting "painel"): { metas: { "2026-12": centavos } }. Vale para todas as telas, inclusive a TV. */
const KEY = "painel";
type PainelSetting = { metas?: Record<string, number> };

export async function getGoal(month: string) {
  const s = await db.setting.findUnique({ where: { key: KEY } });
  const v = (s?.value ?? {}) as PainelSetting;
  const c = v.metas?.[month];
  return typeof c === "number" && c > 0 ? c : null;
}

export async function setGoal(month: string, cents: number | null, actor: { id: string; name: string }) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("mês inválido");
  const s = await db.setting.findUnique({ where: { key: KEY } });
  const v = (s?.value ?? {}) as PainelSetting;
  const metas = { ...(v.metas ?? {}) };
  if (cents && cents > 0) metas[month] = Math.round(cents); else delete metas[month];
  await db.$transaction([
    db.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: { ...v, metas }, updatedBy: actor.name }, update: { value: { ...v, metas }, updatedBy: actor.name } }),
    db.auditLog.create({ data: { actorId: actor.id, action: "painel.goal", entity: "Setting", entityId: KEY, before: { month, cents: v.metas?.[month] ?? null }, after: { month, cents } } }),
  ]);
}
