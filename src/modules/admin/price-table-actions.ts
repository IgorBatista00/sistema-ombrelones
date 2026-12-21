"use server";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/modules/auth/session";
import { applyCalculatedPrices, setMarkup } from "@/modules/pricing/table";
import { allowedMarkupIds, deleteProfile, saveProfile, setProductsProfile } from "@/modules/pricing/profiles";
import { db } from "@/lib/db";

const NO = (m: string) => new AppError("FORBIDDEN", m, 403);
async function run<T>(fn: (actorId: string, allowed: string[] | null) => Promise<T>) {
  try {
    const { user, admin } = await requireAdmin("PRODUCTS");
    const data = await fn(user.id, allowedMarkupIds(admin));
    revalidatePath("/admin/tabela"); revalidatePath("/admin/markup"); revalidatePath("/admin/produtos"); revalidatePath("/produtos", "layout");
    return { ok: true as const, data };
  } catch (e) {
    if (e instanceof AppError) return { ok: false as const, error: e.message };
    console.error(e); return { ok: false as const, error: "Erro inesperado. Tente novamente." };
  }
}
/** Quem tem markups restritos só mexe em produtos e markups liberados para ele; sem markup manual e sem criar/excluir markup. */
async function onlyAllowedProducts(ids: string[], allowed: string[] | null) {
  if (!allowed) return;
  const bad = await db.product.count({ where: { id: { in: ids }, NOT: { markupProfileId: { in: allowed } } } });
  if (bad) throw NO("Há produto selecionado com um markup que não está liberado para você.");
}
export const setMarkupAction = async (ids: string[], markup: string) => run((a, allowed) => { if (allowed) throw NO("O markup manual não está liberado para você. Use um dos markups liberados."); return setMarkup(a, ids, markup); });
export const applyPricesAction = async (ids: string[]) => run(async (a, allowed) => { await onlyAllowedProducts(ids, allowed); return applyCalculatedPrices(a, ids); });
export const setProfileAction = async (ids: string[], profileId: string | null) => run(async (a, allowed) => {
  if (allowed && (!profileId || !allowed.includes(profileId))) throw NO("Este markup não está liberado para você.");
  await onlyAllowedProducts(ids, allowed);
  return setProductsProfile(a, ids, profileId);
});
export const saveProfileAction = async (input: Record<string, string>) => run((a, allowed) => { if (allowed && (!input?.id || !allowed.includes(String(input.id)))) throw NO("Você só pode editar os markups liberados para você."); return saveProfile(a, input); });
export const deleteProfileAction = async (id: string) => run(async (a, allowed) => { if (allowed) throw NO("Excluir markup é só para o administrador."); await deleteProfile(a, id); return true; });
