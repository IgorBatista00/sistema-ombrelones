import { requireAdminPage } from "@/modules/auth/session";
import { scopeOf } from "@/modules/admin-users/scope";
import { formatBRL } from "@/lib/money";
import { periodRange } from "@/modules/quotes/analytics-rules";
import { quotesAnalytics } from "@/modules/quotes/analytics";
import { orderCategoryOptions } from "@/modules/quotes/categories";
import { PageHead, Stat } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { AbcBadge, AbcStrip, BarList, MonthBars, QuoteTabs, Section, pct } from "@/components/admin/quote-dashboard-parts";

export const metadata = { title: "Dashboard de vendas" };

const PERIODS = [["mes", "Este mês"], ["mes-passado", "Mês passado"], ["90d", "Últimos 90 dias"], ["12m", "Últimos 12 meses"], ["ano", "Este ano"], ["ano-passado", "Ano passado"], ["tudo", "Todo o período"]] as const;
const date = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const th = "whitespace-nowrap px-3 py-2.5 font-normal";
const td = "px-3 py-2";

/** Dashboard dos orçamentos: vendas (aprovados), preço médio por item, curva ABC de clientes e produtos, estados e cidades. */
export default async function QuotesDashboard({ searchParams }: { searchParams: Promise<{ periodo?: string; vendedor?: string; categoria?: string }> }) {
  const v = await requireAdminPage("ORDERS");
  const scope = scopeOf(v), showCost = v.admin.level !== "COMERCIAL";
  const sp = await searchParams;
  const period = periodRange(sp.periodo ?? "12m");
  const [a, cats] = await Promise.all([
    quotesAnalytics(scope, { from: period.from, to: period.to, seller: scope ? null : sp.vendedor?.trim() || null, category: sp.categoria || null }, showCost),
    orderCategoryOptions(),
  ]);
  const k = a.kpis;
  return (
    <>
      <PageHead title="Orçamentos" subtitle={scope ? "Suas vendas: orçamentos aprovados por você" : "Vendas fechadas pelos orçamentos (aprovados), sem as vendas canceladas"} />
      <QuoteTabs current="dashboard" />

      <form className="mb-6 flex flex-wrap items-end gap-3" data-dash-filter>
        <label className="text-xs text-muted">Período<Select name="periodo" defaultValue={sp.periodo ?? "12m"} className="mt-1 h-10 min-w-44">{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></label>
        {!scope && <label className="text-xs text-muted">Vendedor<Select name="vendedor" defaultValue={sp.vendedor ?? ""} className="mt-1 h-10 min-w-44"><option value="">Todos</option>{a.sellerOptions.map((s) => <option key={s} value={s}>{s}</option>)}</Select></label>}
        <label className="text-xs text-muted">Categoria do pedido<Select name="categoria" defaultValue={sp.categoria ?? ""} className="mt-1 h-10 min-w-44"><option value="">Todas</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}<option value="sem">Sem categoria</option></Select></label>
        <Button type="submit" className="h-10">Aplicar</Button>
        <p className="basis-full text-xs text-muted">{period.label}{period.from ? ` · ${date(period.from)} a ${date(new Date(period.to!.getTime() - 1))}` : ""}. A venda conta na data de fechamento do orçamento.</p>
      </form>

      <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-dash-kpis>
        <Stat info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Soma do valor total dos orçamentos <b>aprovados</b> no período (data de fechamento), já com descontos e com o frete CIF. Vendas canceladas no Financeiro não entram. Ex.: 3 orçamentos de R$ 1.000, R$ 2.000 e R$ 500 = R$ 3.500.' }} />} label="Vendido" value={formatBRL(k.revenue)} hint={k.freight ? `${formatBRL(k.goods)} em produtos + ${formatBRL(k.freight)} de frete` : "Total dos orçamentos aprovados"} />
        <Stat info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Quantidade de orçamentos aprovados no período. <b>Clientes</b> = clientes diferentes que compraram; <b>novos</b> = a primeira compra da história deles foi neste período; <b>comprou mais de 1 vez</b> = teve 2 ou mais vendas no período.' }} />} label="Vendas" value={k.orders.toLocaleString("pt-BR")} hint={`${k.clients} cliente(s) · ${k.newClients} novo(s) · ${k.repeat} comprou mais de 1 vez`} />
        <Stat info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Vendido ÷ número de vendas. Ex.: R$ 30.000 em 10 vendas = R$ 3.000. A <b>mediana</b> é o valor do meio quando as vendas são colocadas em ordem: metade das vendas fica abaixo dela. Ela não se deixa levar por uma venda muito grande.' }} />} label="Ticket médio" value={formatBRL(k.avgTicket)} hint={k.medianTicket != null ? `Mediana ${formatBRL(k.medianTicket)} (metade das vendas fica abaixo)` : undefined} />
        <Stat info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Soma das quantidades de todos os itens das vendas. <b>Por venda</b> = unidades ÷ número de vendas. <b>Desconto médio</b> = total de descontos (dos itens + geral) ÷ valor cheio dos itens (preço × quantidade, antes do desconto).' }} />} label="Itens vendidos" value={`${k.units.toLocaleString("pt-BR")} unid.`} hint={`${k.itemsPerOrder.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por venda · desconto médio ${pct(k.discountPct)}`} />
        <Stat info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Aprovados ÷ (aprovados + recusados + expirados), contando os orçamentos decididos no período. Ex.: 8 aprovados, 2 recusados → 8 ÷ 10 = 80%. Rascunhos e orçamentos ainda em aberto não entram. <b>Perdido</b> = soma dos recusados e expirados.' }} />} label="Taxa de conversão" value={pct(k.conversion, 0)} hint={k.decided ? `Aprovados ÷ decididos (${k.decided}) · ${k.lostCount} perdido(s) = ${formatBRL(k.lostValue)}` : "Nenhum orçamento decidido no período"} />
        <Stat info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Média de dias entre a <b>data de emissão</b> do orçamento e a <b>data em que foi aprovado</b>. Ex.: um fechou em 2 dias e outro em 10 → (2 + 10) ÷ 2 = 6 dias.' }} />} label="Tempo até fechar" value={k.daysToClose == null ? "—" : `${k.daysToClose.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`} hint="Média entre a emissão e a aprovação" />
        <Stat info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Soma dos orçamentos com situação <b>Emitido</b> ou <b>Enviado</b> hoje (aguardando a resposta do cliente). Não depende do período escolhido: é a carteira de hoje.' }} />} label="Em aberto agora" value={formatBRL(k.openValue)} hint={`${k.openCount} orçamento(s) emitido(s)/enviado(s) aguardando o cliente`} />
        {showCost ? <Stat info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Quanto sobra das vendas de produtos depois de pagar o custo deles, em %.<br/><b>(Vendido em produtos − custo dos produtos) ÷ vendido em produtos.</b><br/>Ex.: vendeu R$ 10.000 em produtos que custaram R$ 6.570 → (10.000 − 6.570) ÷ 10.000 = <b>34,3%</b>.<br/>O custo é o <b>custo médio do Estoque</b> gravado em cada item quando o orçamento foi feito. Frete fica fora. Ainda <b>não</b> desconta imposto, comissão, taxas de cartão e outras despesas, por isso é "bruta".' }} />} label="Margem bruta" value={pct(k.marginPct)} hint={k.marginPct == null ? "Sem custo nos orçamentos" : `Sobre produtos, pelo custo médio do orçamento · ${pct(k.marginCoverage * 100, 0)} das vendas com custo`} />
          : <Stat info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Clientes cuja primeira compra (em todo o histórico) aconteceu dentro do período escolhido.' }} />} label="Clientes novos" value={k.newClients} hint="Primeira compra dentro do período" />}
      </div>

      <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Soma do valor vendido (orçamentos aprovados) em cada mês, pela data de fechamento. Meses sem venda aparecem zerados.' }} />} id="dash-meses" title="Vendas por mês" hint="Passe o mouse sobre a coluna para ver o valor e o número de vendas."><MonthBars data={a.months} /></Section>

      <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: '<b>Preço médio</b> = total vendido do item ÷ unidades vendidas. O total já tem o desconto do item e a parte proporcional do desconto geral do orçamento; frete fora.<br/><b>Menor · maior</b> = menor e maior preço unitário praticado (com desconto do item).<br/><b>Curva ABC</b>: os produtos são ordenados do que mais vendeu (em R$) para o que menos vendeu e o percentual é somado. <b>A</b> = os que juntos fazem os primeiros 80% do valor; <b>B</b> = os próximos 15% (até 95%); <b>C</b> = os 5% finais.<br/><b>% · acum.</b> = participação do produto no total e soma acumulada até ele.' }} />} id="dash-produtos" title="Produtos: preço médio de venda e curva ABC" hint="Preço médio = total vendido do item ÷ unidades (já com desconto do item e a parte do desconto geral do orçamento). Frete fora.">
        <AbcStrip s={a.productSummary} noun="produto(s)" />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-dash-products>
            <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted"><tr>{["ABC", "Produto", "Unid.", "Vendas", "Preço médio", "Menor · maior preço", "Total vendido", "% · acum.", ...(showCost ? ["Margem"] : [])].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {a.products.slice(0, 60).map(({ row: r, share, cumulative, cls }) => (
                <tr key={r.key}>
                  <td className={td}><AbcBadge cls={cls} /></td>
                  <td className={`${td} min-w-[200px] max-w-[300px]`}><div className="flex items-center gap-3"><span className="block h-10 w-10 shrink-0 overflow-hidden rounded border border-line bg-white">{r.image && <img src={r.image} alt="" className="h-full w-full object-contain" loading="lazy" />}</span><span><span className="font-medium leading-snug">{r.name}</span><span className="block text-xs text-muted">{[r.code, r.category].filter(Boolean).join(" · ")}</span></span></div></td>
                  <td className={`${td} tabular-nums`}>{r.qty.toLocaleString("pt-BR")}</td>
                  <td className={`${td} tabular-nums`}>{r.orders}</td>
                  <td className={`${td} whitespace-nowrap font-medium tabular-nums`}>{formatBRL(r.avg)}</td>
                  <td className={`${td} whitespace-nowrap text-xs tabular-nums text-muted`}>{r.min === r.max ? formatBRL(r.min) : `${formatBRL(r.min)} · ${formatBRL(r.max)}`}</td>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{formatBRL(r.total)}</td>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{pct(share * 100)} <span className="text-xs text-muted">· {pct(cumulative * 100)}</span></td>
                  {showCost && <td className={`${td} tabular-nums`}>{pct(r.marginPct)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {!a.products.length && <p className="py-8 text-center text-sm text-muted">Nenhum item vendido no período.</p>}
          {a.products.length > 60 && <p className="pt-3 text-xs text-muted">Mostrando os 60 primeiros de {a.products.length} produtos.</p>}
        </div>
      </Section>

      <div className="grid gap-x-6 lg:grid-cols-2">
        <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Total vendido dos produtos (mesmo cálculo da tabela de produtos) agrupado pela categoria do cadastro.' }} />} id="dash-categorias" title="Por categoria de produto"><BarList rows={a.byCategory} /></Section>
        <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Valor das vendas agrupado pela categoria escolhida no orçamento (ex.: Revenda / lojistas).' }} />} id="dash-categoria-pedido" title="Por categoria do pedido"><BarList rows={a.orderCategories.map((r) => ({ ...r, sub: `${r.orders} venda(s)` }))} /></Section>
      </div>

      <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Os clientes são ordenados do que mais comprou (em R$, no período) para o que menos comprou, e o percentual é somado. <b>A</b> = os que juntos fazem os primeiros 80% do valor; <b>B</b> = os próximos 15%; <b>C</b> = o restante.<br/><b>Ticket médio</b> = total do cliente ÷ número de compras. O cliente é identificado pelo cadastro, senão pelo CNPJ/CPF, senão pelo nome.' }} />} id="dash-clientes" title="Clientes: curva ABC" hint="Classe A = os clientes que, somados, fazem 80% do valor vendido; B = os próximos 15%; C = o restante.">
        <AbcStrip s={a.clientSummary} noun="cliente(s)" />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-dash-clients>
            <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted"><tr>{["ABC", "Cliente", "Cidade", "Compras", "Ticket médio", "Total", "% · acum.", "Última compra"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {a.clients.slice(0, 60).map(({ row: r, share, cumulative, cls }) => (
                <tr key={r.key}>
                  <td className={td}><AbcBadge cls={cls} /></td>
                  <td className={`${td} min-w-[200px] font-medium`}>{r.name}{r.isNew && <span className="ml-2 rounded bg-success/10 px-1.5 py-0.5 text-[11px] font-normal text-success">novo</span>}</td>
                  <td className={`${td} text-muted`}>{r.city ? `${r.city}${r.uf ? `/${r.uf}` : ""}` : r.uf ?? "—"}</td>
                  <td className={`${td} tabular-nums`}>{r.orders}</td>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{formatBRL(r.avg)}</td>
                  <td className={`${td} whitespace-nowrap font-medium tabular-nums`}>{formatBRL(r.total)}</td>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{pct(share * 100)} <span className="text-xs text-muted">· {pct(cumulative * 100)}</span></td>
                  <td className={`${td} whitespace-nowrap text-muted`}>{date(r.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!a.clients.length && <p className="py-8 text-center text-sm text-muted">Nenhuma venda no período.</p>}
          {a.clients.length > 60 && <p className="pt-3 text-xs text-muted">Mostrando os 60 primeiros de {a.clients.length} clientes.</p>}
        </div>
      </Section>

      <div className="grid gap-x-6 lg:grid-cols-2">
        <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Valor vendido agrupado pela UF do cliente: vem do cadastro do cliente; se não tiver, do campo cidade do orçamento (ex.: "Cláudio/MG"). Sem cidade/UF = "Sem UF".' }} />} id="dash-estados" title="Estados que mais compram" hint={a.noPlace ? `${a.noPlace} venda(s) sem cidade no orçamento/cadastro` : undefined}>
          <BarList rows={a.states.map((r) => ({ label: r.label, value: r.value, sub: `${r.orders} venda(s) · ${r.clients} cliente(s)` }))} limit={12} />
        </Section>
        <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Valor vendido agrupado pela cidade do cliente (cadastro do cliente ou campo cidade do orçamento).' }} />} id="dash-cidades" title="Cidades que mais compram">
          <BarList rows={a.cities.map((r) => ({ label: r.label, value: r.value, sub: `${r.orders} venda(s) · ${r.clients} cliente(s)` }))} limit={12} empty="Nenhuma venda com cidade informada." />
        </Section>
      </div>

      {!scope && (
        <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Vendas agrupadas pelo campo "Vendedor" do orçamento. <b>Conversão</b> = aprovados ÷ (aprovados + recusados + expirados) do vendedor no período.' }} />} id="dash-vendedores" title="Vendedores">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-dash-sellers>
              <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted"><tr>{["Vendedor", "Vendas", "Ticket médio", "Conversão", "Total vendido"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">{a.sellers.map((s) => <tr key={s.label}><td className={`${td} font-medium`}>{s.label}</td><td className={`${td} tabular-nums`}>{s.orders}</td><td className={`${td} tabular-nums`}>{formatBRL(s.avg)}</td><td className={`${td} tabular-nums`}>{pct(s.conversion, 0)}</td><td className={`${td} font-medium tabular-nums`}>{formatBRL(s.total)}</td></tr>)}</tbody>
            </table>
            {!a.sellers.length && <p className="py-6 text-center text-sm text-muted">Nenhuma venda no período.</p>}
          </div>
        </Section>
      )}

      <div className="grid gap-x-6 lg:grid-cols-2">
        <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Valor das vendas agrupado pela forma de pagamento escrita no orçamento.' }} />} id="dash-pagamento" title="Formas de pagamento"><BarList rows={a.payments.map((r) => ({ ...r, sub: `${r.orders} venda(s)` }))} /></Section>
        <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Quantidade de orçamentos recusados ou expirados no período, pelo motivo informado ao marcar a perda.' }} />} id="dash-perdas" title="Motivos de perda" hint="Orçamentos recusados ou expirados no período"><BarList rows={a.lostReasons.map((r) => ({ label: r.label, value: r.value }))} money={false} empty="Nenhum orçamento perdido no período." /></Section>
      </div>

      <Section info={<span className="block" dangerouslySetInnerHTML={{ __html: 'Clientes que estão na classe <b>A</b> considerando todas as vendas da história (não só o período) e cuja última compra foi há mais de 90 dias. Ordenados pelo quanto já compraram.' }} />} id="dash-reativar" title="Clientes para reativar" hint="Clientes da curva A (no histórico todo) que estão há mais de 90 dias sem comprar.">
        {a.reactivate.length ? (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm" data-dash-reactivate>
            <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted"><tr>{["Cliente", "Compras (total)", "Comprou ao todo", "Última compra", "Sem comprar há"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{a.reactivate.map((r) => <tr key={r.name + r.last.getTime()}><td className={`${td} font-medium`}>{r.name}</td><td className={`${td} tabular-nums`}>{r.orders}</td><td className={`${td} tabular-nums`}>{formatBRL(r.total)}</td><td className={`${td} text-muted`}>{date(r.last)}</td><td className={`${td} tabular-nums text-warning`}>{r.days} dias</td></tr>)}</tbody>
          </table></div>
        ) : <p className="text-sm text-muted">Nenhum cliente importante parado há mais de 90 dias.</p>}
      </Section>
    </>
  );
}
