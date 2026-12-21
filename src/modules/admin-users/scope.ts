import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

/**
 * Visão restrita do usuário Comercial: só os clientes dele (vendedor responsável), os orçamentos/vendas que ele fez
 * (ou em que é o "Vendedor") e os pedidos do site feitos por empresas que são clientes dele. Demais níveis: tudo.
 */
export type SalesScope = { userId: string; name: string } | null;
export const scopeOf = (v: { user: { id: string; name: string }; admin: { level: string | null } | null }): SalesScope =>
  v.admin?.level === "COMERCIAL" ? { userId: v.user.id, name: v.user.name } : null;

export const quoteWhere = (s: SalesScope): Prisma.QuoteWhereInput =>
  s ? { OR: [{ createdById: s.userId }, { seller: { equals: s.name.trim(), mode: "insensitive" } }] } : {};
export const clientWhere = (s: SalesScope): Prisma.ClientWhereInput => (s ? { ownerId: s.userId } : {});

async function myCnpjs(s: NonNullable<SalesScope>) {
  return (await db.client.findMany({ where: { ownerId: s.userId, cnpj: { not: null } }, select: { cnpj: true } })).map((c) => c.cnpj!);
}
export const companyWhere = async (s: SalesScope): Promise<Prisma.CompanyWhereInput> => (s ? { cnpj: { in: await myCnpjs(s) } } : {});
export const orderWhere = async (s: SalesScope): Promise<Prisma.OrderWhereInput> => (s ? { company: { cnpj: { in: await myCnpjs(s) } } } : {});
/** Mesma regra da comissão: a venda é de quem está como "Vendedor"; sem vendedor, de quem criou o orçamento. */
export const saleWhere = (s: SalesScope): Prisma.SaleWhereInput =>
  s ? { OR: [{ seller: { equals: s.name.trim(), mode: "insensitive" } }, { AND: [{ OR: [{ seller: null }, { seller: "" }] }, { quote: { createdById: s.userId } }] }] } : {};

const deny = () => { throw new AppError("NOT_FOUND", "Registro não encontrado ou de outro vendedor.", 404); };
export async function assertQuote(s: SalesScope, id: string) { if (s && !(await db.quote.count({ where: { id, ...quoteWhere(s) } }))) deny(); }
export async function assertClient(s: SalesScope, id: string) { if (s && !(await db.client.count({ where: { id, ...clientWhere(s) } }))) deny(); }
export async function assertOrder(s: SalesScope, id: string) { if (s && !(await db.order.count({ where: { id, ...(await orderWhere(s)) } }))) deny(); }
export async function assertCompany(s: SalesScope, id: string) { if (s && !(await db.company.count({ where: { id, ...(await companyWhere(s)) } }))) deny(); }
