"use server";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/modules/auth/session";
import { scopeOf } from "@/modules/admin-users/scope";
import { deleteClient, saveClientManual } from "@/modules/clients/service";
import { CLIENT_COLS, type ClientCol } from "@/modules/clients/rules";
import { isValidCnpj, normalizeCnpj } from "@/modules/companies/cnpj";
import { getCnpjProvider } from "@/modules/integrations/cnpj";

export async function deleteClientAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const v = await requireAdmin("CUSTOMERS");
    await deleteClient(v.user.id, String(id), scopeOf(v));
    revalidatePath("/admin/clientes");
    return { ok: true };
  } catch (e) { if (e instanceof AppError) return { ok: false, error: e.message }; console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." }; }
}

type R<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (e: unknown): { ok: false; error: string } => { if (e instanceof AppError) return { ok: false, error: e.message }; console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." }; };

/** Cria (id vazio) ou atualiza um cliente do cadastro comercial. */
export async function saveClientAction(id: string | null, input: Record<string, string>, ownerId?: string | null): Promise<R<{ id: string; code: string | null; name: string; warnings: string[] }>> {
  try {
    const v = await requireAdmin("CUSTOMERS"); const { user } = v;
    const clean: Partial<Record<ClientCol, string>> = {};
    for (const [k, v] of Object.entries(input ?? {})) if (CLIENT_COLS.has(k) && typeof v === "string") clean[k as ClientCol] = v.slice(0, 2000);
    const scope = scopeOf(v);
    const data = await saveClientManual(user.id, id ? String(id) : null, clean, { scope, ownerId: scope || ownerId === undefined ? undefined : ownerId ? String(ownerId) : null });
    revalidatePath("/admin/clientes");
    return { ok: true, data };
  } catch (e) { return fail(e); }
}

/** Consulta o CNPJ e devolve os campos do formulário de cliente (nada é gravado). */
export async function lookupClientCnpjAction(cnpj: string): Promise<R<Partial<Record<ClientCol, string>>>> {
  try {
    await requireAdmin("CUSTOMERS");
    if (!isValidCnpj(String(cnpj))) throw new AppError("VALIDATION", "CNPJ inválido. Confira os números.", 422);
    const r = await getCnpjProvider().lookup(normalizeCnpj(String(cnpj))).catch(() => null);
    if (!r) throw new AppError("NOT_FOUND", "Não foi possível consultar este CNPJ agora. Preencha os dados manualmente.", 404);
    const a = r.address;
    const out: Partial<Record<ClientCol, string>> = { nome: r.legalName, nome_fantasia: r.tradeName ?? "", telefone: r.phone ?? "", email: (r.email ?? "").toLowerCase() };
    if (a) Object.assign(out, { endereco: [a.street, a.number, a.complement].filter(Boolean).join(", "), bairro: a.district, cidade: a.city, uf: a.state, cep: a.zipCode });
    return { ok: true, data: out };
  } catch (e) { return fail(e); }
}
