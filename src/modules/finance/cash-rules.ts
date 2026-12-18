import { z } from "zod";

export const ACCOUNT_KINDS = [["corrente", "Conta corrente"], ["poupanca", "Poupança"], ["investimento", "Investimento / aplicação"], ["dinheiro", "Dinheiro em espécie"], ["outra", "Outra"]] as const;
export const kindLabel = (k: string) => ACCOUNT_KINDS.find(([v]) => v === k)?.[1] ?? "Outra";

/** "1.234,56", "-500", "R$ 10,5" ou número → centavos (aceita saldo negativo, ex.: cheque especial). */
export function parseMoney(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) : NaN;
  let s = String(v ?? "").trim().replace(/R\$|\s/g, "");
  if (!s) return NaN;
  const neg = s.startsWith("-") || (s.startsWith("(") && s.endsWith(")"));
  s = s.replace(/[-()]/g, "");
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : /^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, "")) : Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) * (neg ? -1 : 1) : NaN;
}

const money = z.union([z.string(), z.number()]).transform(parseMoney).refine((v) => Number.isFinite(v) && Math.abs(v) <= 100_000_000_000, "Informe o valor (ex.: 12.345,67)");
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);

export const accountSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome para a conta").max(60),
  bank: opt(60), agency: opt(20), accountNumber: opt(30), notes: opt(300),
  kind: z.enum(ACCOUNT_KINDS.map(([k]) => k) as [string, ...string[]]).default("corrente"),
});
export const newAccountSchema = accountSchema.extend({ balance: money });
export const balanceSchema = z.object({ balance: money, note: opt(200) });
