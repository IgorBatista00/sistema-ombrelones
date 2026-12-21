import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { formatBRL } from "@/lib/money";
import { requireAdminPage } from "@/modules/auth/session";
import { quoteWhere, saleWhere, scopeOf } from "@/modules/admin-users/scope";
import { commissionOf, fmtCommission } from "@/modules/admin-users/commission";
import { PageHead, Stat } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";

export const metadata = { title: "Minhas vendas" };
const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const monthKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
const monthLabel = (k: string) => `${MES[Number(k.slice(5)) - 1]} de ${k.slice(0, 4)}`;
const shift = (k: string, n: number) => { const t = Number(k.slice(0, 4)) * 12 + Number(k.slice(5)) - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };
const start = (k: string) => new Date(`${k}-01T00:00:00-03:00`);

/** Só do Comercial: as vendas que ele fechou no mês e a comissão dele. Nada da empresa inteira. */
export default async function MySales({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const v = await requireAdminPage("ORDERS");
  const scope = scopeOf(v);
  if (!scope) redirect("/admin/usuarios?aba=comissoes");
  const sp = await searchParams;
  const current = monthKey(new Date());
  const mes = /^\d{4}-\d{2}$/.test(sp.mes ?? "") && sp.mes! <= current ? sp.mes! : current;
  const bps = v.admin.commissionBps;
  const [sales, open] = await Promise.all([
    db.sale.findMany({ where: { status: "ATIVA", closedAt: { gte: start(mes), lt: start(shift(mes, 1)) }, ...saleWhere(scope) }, orderBy: { closedAt: "desc" },
      select: { id: true, code: true, clientName: true, closedAt: true, totalCents: true, paymentTerms: true, receivables: { where: { status: { not: "CANCELADO" } }, select: { amountCents: true, receivedCents: true, status: true } } } }),
    db.quote.aggregate({ where: { status: { in: ["EMITIDO", "ENVIADO"] }, ...quoteWhere(scope) }, _count: true, _sum: { totalCents: true } }),
  ]);
  const total = sales.reduce((a, s) => a + s.totalCents, 0);
  const commission = bps != null ? commissionOf(total, bps) : null;
  const received = (s: (typeof sales)[number]) => s.receivables.reduce((a, r) => a + (r.status === "RECEBIDO" ? r.receivedCents ?? r.amountCents : 0), 0);

  return (
    <>
      <PageHead title="Minhas vendas" subtitle={`Vendas fechadas por você e a sua comissão${bps != null ? ` (${fmtCommission(bps)} sobre o valor total)` : ""}`} />
      {v.admin.salesTableId && <p className="mb-4 text-sm"><Link className="link" href="/admin/minhas-vendas/tabela" data-my-table>Ver minha tabela de venda</Link> <span className="text-muted">· os valores que você usa nos orçamentos</span></p>}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/admin/minhas-vendas?mes=${shift(mes, -1)}`} className="whitespace-nowrap rounded px-3 py-2 hover:bg-ink/5">‹ Mês anterior</Link>
        <strong className="px-2 font-medium first-letter:uppercase">{monthLabel(mes)}{mes === current ? " (até hoje)" : ""}</strong>
        {mes < current && <Link href={`/admin/minhas-vendas?mes=${shift(mes, 1)}`} className="whitespace-nowrap rounded px-3 py-2 hover:bg-ink/5">Próximo mês ›</Link>}
      </div>
      <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-my-sales>
        <Stat label="Vendas fechadas" value={sales.length} hint={sales.length ? `Ticket médio ${formatBRL(Math.round(total / sales.length))}` : "Nenhuma venda neste mês"} />
        <Stat label="Total vendido" value={formatBRL(total)} hint="Valor total das vendas (orçamentos fechados)" />
        <Stat label="Minha comissão" value={commission == null ? "—" : formatBRL(commission)} hint={bps == null ? "Comissão ainda não configurada: fale com o administrador" : `${fmtCommission(bps)} sobre ${formatBRL(total)}`} />
        <Stat label="Orçamentos em aberto" value={open._count} hint={`${formatBRL(open._sum.totalCents ?? 0)} aguardando o cliente`} />
      </div>
      <h2 className="label mb-3 mt-8">Vendas do mês</h2>
      {sales.length === 0 ? <div className="card p-8 text-center text-sm text-muted">Nenhuma venda fechada em {monthLabel(mes)}.</div> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted"><tr>{["Venda", "Cliente", "Fechada em", "Pagamento", "Valor total", "Recebido", "Comissão"].map((h) => <th key={h} className="whitespace-nowrap px-4 py-3 font-normal">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{sales.map((s) => {
              const rec = received(s);
              return (
                <tr key={s.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-medium" data-label="Venda">{s.code}</td>
                  <td className="px-4 py-2.5" data-label="Cliente">{s.clientName}</td>
                  <td className="whitespace-nowrap px-4 py-2.5" data-label="Fechada em">{s.closedAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td>
                  <td className="px-4 py-2.5 text-xs" data-label="Pagamento">{s.paymentTerms}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums" data-label="Valor total">{formatBRL(s.totalCents)}</td>
                  <td className="whitespace-nowrap px-4 py-2.5" data-label="Recebido">{rec >= s.totalCents ? <Badge tone="success">Recebido</Badge> : rec > 0 ? <span className="tabular-nums">{formatBRL(rec)}</span> : <span className="text-muted">Em aberto</span>}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums" data-label="Comissão">{bps == null ? "—" : formatBRL(commissionOf(s.totalCents, bps))}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">Entram as vendas fechadas e ativas do mês em que você é o vendedor (ou criou o orçamento). Vendas canceladas saem da conta. O valor final da comissão é confirmado pelo administrador.</p>
    </>
  );
}
