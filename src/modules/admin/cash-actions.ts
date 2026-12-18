"use server";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/modules/auth/session";
import { createAccount, deleteAccount, setAccountActive, setBalance, updateAccount } from "@/modules/finance/cash";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
async function run<T>(fn: (actorId: string) => Promise<T>): Promise<Result<T>> {
  try { const { user } = await requireAdmin("FINANCE"); const data = await fn(user.id); revalidatePath("/admin/caixa"); revalidatePath("/admin"); return { ok: true, data }; }
  catch (e) { if (e instanceof AppError) return { ok: false, error: e.message }; console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." }; }
}
export const createAccountAction = async (p: unknown) => run(async (a) => { await createAccount(a, p); return true; });
export const updateAccountAction = async (id: string, p: unknown) => run(async (a) => { await updateAccount(a, String(id), p); return true; });
export const setBalanceAction = async (id: string, p: unknown) => run((a) => setBalance(a, String(id), p));
export const setAccountActiveAction = async (id: string, active: boolean) => run(async (a) => { await setAccountActive(a, String(id), !!active); return true; });
export const deleteAccountAction = async (id: string) => run(async (a) => { await deleteAccount(a, String(id)); return true; });
