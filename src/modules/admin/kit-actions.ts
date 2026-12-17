"use server";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/modules/auth/session";
import { createKitProduct, saveKitItems } from "@/modules/products/kits";

type R<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (e: unknown): { ok: false; error: string } => { if (e instanceof AppError) return { ok: false, error: e.message }; console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." }; };

export async function saveKitItemsAction(productId: string, items: { variantId: string; quantity: number }[]): Promise<R<{ count: number; costFinalCents: number | null }>> {
  try {
    const { user } = await requireAdmin("PRODUCTS");
    const r = await saveKitItems(user.id, String(productId), items);
    revalidatePath(`/admin/produtos/${productId}`); revalidatePath("/produtos", "layout");
    return { ok: true, data: r };
  } catch (e) { return fail(e); }
}

/** "Criar no site" a partir de um conjunto da Lojista Tabela: cria o produto-conjunto (oculto, para revisar e publicar). */
export async function createKitProductAction(input: unknown): Promise<R<{ id: string }>> {
  try {
    const { user } = await requireAdmin("PRODUCTS");
    const r = await createKitProduct(user.id, input);
    revalidatePath("/admin/produtos");
    return { ok: true, data: r };
  } catch (e) { return fail(e); }
}
