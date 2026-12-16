"use server";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/modules/auth/session";
import { saveSupplier } from "@/modules/products/service";
import { getCnpjProvider } from "@/modules/integrations/cnpj";
import { isValidCnpj, normalizeCnpj } from "@/modules/companies/cnpj";
import { changePromisedDate, createPurchaseOrder, deleteReceipt, registerReceipt, setPoStatus, updatePurchaseOrder } from "@/modules/purchase-orders/service";

type R<T> = { ok: true; data: T } | { ok: false; error: string };
async function run<T>(fn: (actorId: string) => Promise<T>, paths: string[] = []): Promise<R<T>> {
  try {
    const { user } = await requireAdmin("STOCK");
    const data = await fn(user.id);
    for (const p of ["/admin/ordens-compra", "/admin/meu-dia", ...paths]) revalidatePath(p);
    return { ok: true, data };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." };
  }
}

export const createPoAction = async (input: unknown) => run((a) => createPurchaseOrder(a, input));
export const updatePoAction = async (id: string, input: unknown) => run((a) => updatePurchaseOrder(a, id, input), [`/admin/ordens-compra/${id}`]);
export const changePoDateAction = async (id: string, input: { promisedAt?: string; reason?: string }) => run((a) => changePromisedDate(a, id, input), [`/admin/ordens-compra/${id}`]);
export const registerPoReceiptAction = async (id: string, input: unknown) => run((a) => registerReceipt(a, id, input), [`/admin/ordens-compra/${id}`]);
export const deletePoReceiptAction = async (orderId: string, receiptId: string) => run((a) => deleteReceipt(a, receiptId), [`/admin/ordens-compra/${orderId}`]);
export const setPoStatusAction = async (id: string, action: "encerrar" | "cancelar" | "reabrir", reason?: string) => run((a) => setPoStatus(a, id, action, reason), [`/admin/ordens-compra/${id}`]);

/** Cadastra um fornecedor direto da OC (mesmas regras de Fornecedores). */
export const createSupplierFromPoAction = async (input: unknown) => run(async (a) => {
  const s = await saveSupplier(a, input);
  revalidatePath("/admin/fornecedores");
  return { id: s.id, name: s.tradeName || s.legalName, legalName: s.legalName, cnpj: s.cnpj, contact: s.contact, phone: s.phone, email: s.email };
});

/** Consulta o CNPJ do fornecedor para preencher razão social, nome fantasia, telefone e e-mail. */
export const lookupSupplierCnpjAction = async (cnpj: string) => run(async () => {
  if (!isValidCnpj(cnpj)) throw new AppError("VALIDATION", "CNPJ inválido. Confira os números.", 422);
  const r = await getCnpjProvider().lookup(normalizeCnpj(cnpj)).catch(() => null);
  if (!r) throw new AppError("NOT_FOUND", "Não foi possível consultar este CNPJ agora. Preencha os dados manualmente.", 404);
  const a = r.address;
  return {
    legalName: r.legalName, tradeName: r.tradeName, phone: r.phone, email: r.email,
    address: a ? [`${a.street}${a.number ? `, ${a.number}` : ""}`, a.district, `${a.city}/${a.state}`].filter(Boolean).join(" · ") : null,
  };
});
