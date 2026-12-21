"use server";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/modules/auth/session";
import { saveKits, setProductIpi } from "@/modules/pricing/kits";
import { deleteSalesTable, saveSalesTable } from "@/modules/pricing/sales-tables";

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

export async function setIpiAction(productId: string, pct: number | null): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { user } = await requireAdmin("PRODUCTS");
    await setProductIpi(user.id, String(productId), pct);
    return { ok: true };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." };
  }
}

// ---------------------------------------------------------------- tabelas de venda por usuário
async function tableAdmin() {
  const v = await requireAdmin("PRODUCTS");
  if (v.admin.level !== "ADM") throw new AppError("FORBIDDEN", "Só o Adm cria e altera as tabelas de venda. Os demais usuários só podem ver.", 403);
  return v;
}
export async function saveSalesTableAction(input: unknown): Promise<{ ok: true; data: { id: string; items: number } } | { ok: false; error: string }> {
  try { const { user } = await tableAdmin(); const data = await saveSalesTable(user.id, input); revalidatePath("/admin/lojista-tabela"); return { ok: true, data }; }
  catch (e) { if (e instanceof AppError) return { ok: false, error: e.message }; console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." }; }
}
export async function deleteSalesTableAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try { const { user } = await tableAdmin(); await deleteSalesTable(user.id, String(id)); revalidatePath("/admin/lojista-tabela"); return { ok: true }; }
  catch (e) { if (e instanceof AppError) return { ok: false, error: e.message }; console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." }; }
}
