/** Comissão por usuário: regras puras (percentual ↔ centésimos de %, cálculo e vínculo da venda ao vendedor). */
import { z } from "zod";

/** "3", "3,5", "2.25", "" → centésimos de % (350 = 3,5%) ou null (sem comissão). */
export function parseCommission(v: unknown): number | null {
  const s = String(v ?? "").trim().replace("%", "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 100) return NaN;
  return Math.round(n * 100);
}
export const commissionField = z.union([z.string(), z.number(), z.null()]).optional()
  .transform(parseCommission).refine((v) => v === null || Number.isFinite(v), "Comissão: informe um percentual entre 0 e 100 (ex.: 3 ou 2,5).");

export const fmtCommission = (bps: number | null | undefined) => (bps == null ? "" : `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`);
export const commissionOf = (totalCents: number, bps: number) => Math.round((totalCents * bps) / 10_000);

const norm = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/** A venda é do usuário quando o "Vendedor" do orçamento tem o nome dele; sem vendedor, vale quem criou o orçamento. */
export function saleBelongsTo(sale: { seller: string | null; quoteCreatedById: string | null }, user: { id: string; name: string }) {
  return norm(sale.seller) ? norm(sale.seller) === norm(user.name) : sale.quoteCreatedById === user.id;
}
