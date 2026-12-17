"use server";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/modules/auth/session";
import { saveKits } from "@/modules/pricing/kits";

export async function saveKitsAction(kits: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { user } = await requireAdmin("PRODUCTS");
    await saveKits(user.id, kits);
    revalidatePath("/admin/lojista-tabela");
    return { ok: true };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." };
  }
}
