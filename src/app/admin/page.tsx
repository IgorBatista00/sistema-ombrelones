import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer, requireAdminPage } from "@/modules/auth/session";
import { homeFor } from "@/modules/admin/menu";
import { getDashboardMetrics } from "@/modules/admin/metrics";
import { financeDashboard } from "@/modules/finance/queries";
import { formatBRL } from "@/lib/money";
import { PageHead, Stat, Table, Td } from "@/components/admin/ui";
import { operationResult, resultFilterSchema } from "@/modules/finance/operation-result";
import { OperationResult } from "@/components/admin/operation-result";
import { channelSales, dashboardPeriod, MONTH_OPTIONS, monthlyRevenue, PERIODS } from "@/modules/admin/channel-sales";
import { RevenueEvolution } from "@/components/admin/revenue-evolution";
import { range } from "@/modules/mercadolivre/service";
import { listStock } from "@/modules/inventory/admin-queries";
import { db } from "@/lib/db";
import { getStockDisplay } from "@/modules/inventory/movements";

const CH_COLOR = { direto: "#112750", site: "#FF6B2B", ml: "#6E8BC0" } as const;
const pct = (bps: number) => `${(bps / 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;


export default async function Dashboard({ searchParams }: { searchParams: Promise<{ dias?: string; de?: string; ate?: string; rde?: string; rate?: string; meses?: string }> }) {
  const v = await getViewer();
  if (v.admin && (!v.admin.permissions.includes("DASHBOARD") || v.admin.hiddenTabs.includes("/admin"))) redirect(homeFor(v.admin.permissions, v.admin.hiddenTabs, v.admin.level)); // quem não tem Dashboard cai na primeira área liberada
  const { admin } = await requireAdminPage("DASHBOARD");
  const canFinance = admin.permissions.includes("FINANCE"); // valores financeiros só para quem tem acesso ao Financeiro
  const sp = await searchParams;
  const p = dashboardPeriod(sp);
  const { gte: from, lt: to } = range(p.de, p.ate);
  const keepRes = `${sp.rde ? `&rde=${sp.rde}` : ""}${sp.rate ? `&rate=${sp.rate}` : ""}`;
  const meses = MONTH_OPTIONS.find((n) => String(n) === sp.meses) ?? 12;
  const [m, cs, fin, res, monthly] = await Promise.all([getDashboardMetrics(from, to), channelSales(p.de, p.ate), canFinance ? financeDashboard(from, to) : null, canFinance ? operationResult(resultFilterSchema.parse(sp)) : null, monthlyRevenue(meses)]);
  const keepAll = new URLSearchParams(Object.entries(sp).filter(([k, v]) => k !== "meses" && typeof v === "string") as [string, string][]).toString();
  const dBr = (iso: string) => iso.split("-").reverse().join("/");
  // mercadoria em estoque agora (mesma conta da aba Estoque: saldo físico × custo médio; sem médio, custo do cadastro)
  const canStock = admin.permissions.includes("STOCK") || canFinance;
  const stockRows = canStock ? (await listStock({}, await getStockDisplay())).filter((r) => !r.madeToOrder) : [];
  const stock = { value: stockRows.reduce((a, r) => a + (r.valueCents ?? 0), 0), units: stockRows.reduce((a, r) => a + r.onHand, 0), skus: stockRows.filter((r) => r.onHand > 0).length, noCost: stockRows.filter((r) => r.onHand > 0 && r.valueCents == null).length };
  // caixa: saldos informados na aba Caixa (só para quem tem Financeiro)
  const cash = canFinance ? await db.bankAccount.findMany({ where: { active: true }, select: { balanceCents: true, balanceAt: true } }) : null;
  const cashTotal = cash?.reduce((a, c) => a + c.balanceCents, 0) ?? 0;
  const cashOldest = cash?.length ? cash.reduce((o, c) => (c.balanceAt < o ? c.balanceAt : o), cash[0].balanceAt) : null;
  const cashAge = cashOldest ? Math.floor((Date.now() - cashOldest.getTime()) / 86_400_000) : 0;
  const d = (x: Date | null) => (x ? x.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");

  return (
    <>
      <PageHead title="Dashboard" subtitle={`${p.label} (${dBr(p.de)} a ${dBr(p.ate)}) · vendas diretas, site e Mercado Livre`} />
      <form action="/admin" className="-mt-4 mb-6 flex flex-wrap items-end gap-2 text-sm" data-dash-period>
        {sp.rde && <input type="hidden" name="rde" value={sp.rde} />}{sp.rate && <input type="hidden" name="rate" value={sp.rate} />}
        <div className="chips-scroll flex gap-1">
          {PERIODS.map(([k, l]) => <Link key={k} href={`/admin?dias=${k}${keepRes}`} aria-current={p.key === k ? "page" : undefined} className={`whitespace-nowrap rounded px-3 py-1.5 ${p.key === k ? "bg-ink text-canvas" : "hover:bg-ink/5"}`}>{l}</Link>)}
        </div>
        <label className="text-xs text-muted">De<input type="date" name="de" defaultValue={p.de} className="ml-1 h-9 rounded border border-line px-2 text-ink" /></label>
        <label className="text-xs text-muted">Até<input type="date" name="ate" defaultValue={p.ate} className="ml-1 h-9 rounded border border-line px-2 text-ink" /></label>
        <button className={`h-9 rounded border px-3 ${p.key === "custom" ? "border-ink bg-ink text-canvas" : "border-ink/70"}`}>Aplicar</button>
      </form>
      <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-dash-kpis>
        <Stat label="Faturamento (todos os canais)" value={formatBRL(cs.totalCents)} hint={cs.channels.map((c) => `${c.label} ${pct(c.shareBps)}`).join(" · ")} />
        <Stat label="Ticket médio" value={formatBRL(cs.avgTicketCents)} hint={`Sobre ${cs.count} venda(s) no período`} />
        <Stat label="Vendas" value={cs.count} hint={cs.channels.map((c) => `${c.count} ${c.key === "direto" ? "diretas" : c.key === "site" ? "no site" : "no ML"}`).join(" · ")} />
        <Stat label="Clientes que compraram" value={cs.buyers} hint={`${cs.clientsCount} no cadastro de clientes · ${cs.siteAccounts} conta(s) ativa(s) no site`} />
      </div>

      <section aria-labelledby="dash-canais" className="card mt-4 p-5" data-dash-channels>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="dash-canais" className="label">Faturamento por canal</h2>
          <span className="text-xs text-muted">% do faturamento de {dBr(p.de)} a {dBr(p.ate)}</span>
        </div>
        {cs.totalCents > 0 && (
          <div className="mb-5 flex h-3 w-full gap-[2px] overflow-hidden rounded" role="img" aria-label={cs.channels.map((c) => `${c.label}: ${pct(c.shareBps)}`).join(", ")}>
            {cs.channels.filter((c) => c.cents > 0).map((c) => <div key={c.key} title={`${c.label}: ${pct(c.shareBps)} · ${formatBRL(c.cents)}`} style={{ width: `${c.shareBps / 100}%`, background: CH_COLOR[c.key] }} />)}
          </div>
        )}
        <ul className="grid gap-4 sm:grid-cols-3">
          {cs.channels.map((c) => (
            <li key={c.key} className="min-w-0" data-channel={c.key}>
              <div className="flex items-center gap-2 text-sm"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: CH_COLOR[c.key] }} aria-hidden /><span className="font-medium">{c.label}</span><span className="ml-auto text-lg font-medium tabular-nums">{pct(c.shareBps)}</span></div>
              <p className="mt-1 text-xl tabular-nums">{formatBRL(c.cents)}</p>
              <p className="mt-0.5 text-xs text-muted">{c.count} venda(s){c.count ? ` · ticket ${formatBRL(c.ticketCents)}` : ""} · {c.hint}</p>
            </li>
          ))}
        </ul>
        {cs.totalCents === 0 && <p className="mt-3 text-sm text-muted">Nenhuma venda no período. Vendas diretas entram quando o orçamento é marcado como Aprovado (fechado).</p>}
      </section>
      <section aria-labelledby="dash-evolucao" className="card mt-4 p-5" data-dash-evolution>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="dash-evolucao" className="label">Evolução do faturamento mês a mês</h2>
          <div className="flex gap-1 text-xs">
            {MONTH_OPTIONS.map((n) => <Link key={n} scroll={false} href={`/admin?${keepAll ? `${keepAll}&` : ""}meses=${n}`} aria-current={meses === n ? "page" : undefined} className={`rounded px-2.5 py-1 ${meses === n ? "bg-ink text-canvas" : "hover:bg-ink/5"}`}>{n} meses</Link>)}
          </div>
        </div>
        <RevenueEvolution rows={monthly} />
      </section>
      {(canStock || cash) && <div className="mt-4 grid gap-4 sm:grid-cols-2" data-dash-assets>
        {canStock && <Link href="/admin/estoque" data-dash-stock className="[&_.card]:border-l-4 [&_.card]:border-l-brand"><Stat label="Mercadoria em estoque (custo médio)" value={formatBRL(stock.value)}
          hint={`${stock.units.toLocaleString("pt-BR")} unidades · ${stock.skus} produto(s) em estoque${stock.noCost ? ` · ${stock.noCost} sem custo` : ""} · valor de hoje`} /></Link>}
        {cash && <Link href="/admin/caixa" data-dash-cash className="[&_.card]:border-l-4 [&_.card]:border-l-ink"><Stat label="Caixa (contas bancárias)" value={<span className={cashTotal < 0 ? "text-danger" : ""}>{formatBRL(cashTotal)}</span>}
          hint={cash.length ? `${cash.length} conta(s) · ${cashAge <= 0 ? "saldos de hoje" : `saldo mais antigo de ${cashAge} dia(s) atrás`}` : "Nenhuma conta cadastrada · cadastre na aba Caixa"} /></Link>}
      </div>}
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Link href="/admin/pedidos?financeiro=AWAITING_PAYMENT"><Stat label="Aguardando pagamento" value={m.awaitingPayment} /></Link>
        <Link href="/admin/logistica"><Stat label="Cotações de frete pendentes" value={m.quoteRequests} /></Link>
        <Link href="/admin/pedidos?logistico=NOT_RELEASED&financeiro=PAID"><Stat label="Aguardando expedição" value={m.awaitingShipment} /></Link>
      </div>
      {res && <OperationResult r={res} keep={{ dias: sp.dias, de: sp.de, ate: sp.ate }} />}
      {fin && (
        <section aria-labelledby="dash-fin" className="mt-10">
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h2 id="dash-fin" className="label">Financeiro · contas a receber</h2>
            <Link href="/admin/financeiro?aba=receber" className="link text-xs">Abrir contas a receber</Link>
          </div>
          <div className="kpis grid gap-4 sm:grid-cols-3">
            <Link href="/admin/financeiro?aba=receber&situacao=abertas" data-dash="aberto"><Stat label="A receber (em aberto)" value={formatBRL(fin.open.cents)}
              hint={`${fin.open.count} parcela(s) · ${formatBRL(fin.next7.cents)} vencem nos próximos 7 dias${fin.undefinedDue.count ? ` · ${formatBRL(fin.undefinedDue.cents)} sem vencimento definido` : ""}`} /></Link>
            <Link href="/admin/financeiro?aba=receber&situacao=atrasado" data-dash="atraso" className={fin.overdue.cents > 0 ? "[&_.card]:border-danger/40 [&_.card]:bg-danger/[0.04] [&_.card_p:nth-child(2)]:text-danger" : ""}>
              <Stat label="Em atraso" value={formatBRL(fin.overdue.cents)} hint={fin.overdue.count ? `${fin.overdue.count} parcela(s) vencida(s) e não recebida(s)` : "Nenhuma parcela vencida"} /></Link>
            <Link href="/admin/financeiro?aba=receber&situacao=recebido" data-dash="recebido"><Stat label={`Recebido (${p.label.toLowerCase()})`} value={formatBRL(fin.received.cents)}
              hint={`${formatBRL(fin.received.parcels)} de vendas (${fin.received.parcelsCount} parcela(s))${fin.received.othersCount ? ` + ${formatBRL(fin.received.others)} de outras receitas` : ""}`} /></Link>
          </div>
          {fin.upcoming.length > 0 && (
            <div className="mt-4">
              <Table head={["Vencimento", "Pedido", "Cliente", "Parcela", "Valor", ""]}>
                {fin.upcoming.map((r) => (
                  <tr key={r.id}>
                    <Td className={r.late ? "font-medium text-danger" : ""}>{d(r.dueDate)}{r.late && " · atrasada"}</Td>
                    <Td>{r.sale.code}</Td><Td className="max-w-64 truncate">{r.sale.clientName}</Td><Td className="text-xs">{r.label}</Td><Td>{formatBRL(r.amountCents)}</Td>
                    <Td className="text-right"><Link className="link text-xs" href={`/admin/financeiro/venda/${r.sale.id}`}>Ver venda</Link></Td>
                  </tr>
                ))}
              </Table>
              <p className="mt-2 text-xs text-muted">Parcelas atrasadas e as que vencem nos próximos 7 dias (até 8). Pedidos pagos pelo site estão em “Faturamento”, acima.</p>
            </div>
          )}
        </section>
      )}
      <h2 className="label mb-3 mt-10">Produtos mais vendidos (todos os canais)</h2>
      <Table head={["Código", "Produto", "Canais", "Quantidade", "Valor"]} empty={cs.topProducts.length === 0}>
        {cs.topProducts.map((t) => <tr key={t.key}><Td className="font-mono text-xs">{t.code || "—"}</Td><Td className="max-w-80 truncate">{t.name}</Td><Td className="text-xs">{t.channels.map((c) => c === "direto" ? "Direta" : c === "site" ? "Site" : "Mercado Livre").join(" · ")}</Td><Td>{t.quantity}</Td><Td>{formatBRL(t.totalCents)}</Td></tr>)}
      </Table>
    </>
  );
}
