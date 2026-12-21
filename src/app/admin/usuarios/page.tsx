import Link from "next/link";
import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";
import { adminUsersView, commissionReport, getLevelMatrix } from "@/modules/admin-users/service";
import { fmtCommission } from "@/modules/admin-users/commission";
import { formatBRL } from "@/lib/money";
import { db } from "@/lib/db";
import { MENU } from "@/modules/admin/menu";
import { AREAS, LEVELS, permissionsFor, type LevelKey } from "@/modules/admin-users/levels";
import { LevelMatrixEditor, NewUserButton, UserRowActions } from "@/components/admin/users-manager";

export const metadata = { title: "Usuários" };
const dt = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "Nunca entrou");

const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const monthKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
const monthLabel = (k: string) => `${MES[Number(k.slice(5)) - 1]} de ${k.slice(0, 4)}`;
const shiftMonth = (k: string, n: number) => { const t = Number(k.slice(0, 4)) * 12 + Number(k.slice(5)) - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ aba?: string; mes?: string }> }) {
  const { user: me } = await requireAdminPage("ADMIN_USERS");
  const sp = await searchParams;
  const aba = sp.aba === "niveis" ? "niveis" : sp.aba === "comissoes" ? "comissoes" : "usuarios";
  const current = monthKey(new Date());
  const mes = /^\d{4}-\d{2}$/.test(sp.mes ?? "") && sp.mes! <= current ? sp.mes! : current;
  const report = aba === "comissoes" ? await commissionReport(new Date(`${mes}-01T00:00:00-03:00`), new Date(`${shiftMonth(mes, 1)}-01T00:00:00-03:00`)) : null;
  const [users, matrix, markups] = await Promise.all([adminUsersView(), getLevelMatrix(), db.markupProfile.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true } })]);
  const tableNames = new Map((await db.salesTable.findMany({ select: { id: true, name: true } })).map((t) => [t.id, t.name]));
  const tabLabel = (h: string) => MENU.find((m) => m.href === h)?.label ?? h;
  const counts = Object.fromEntries(LEVELS.map((l) => [l.key, users.filter((u) => u.active && u.level === l.key).length]));
  const areasOf = (lv: string | null) => (lv === "ADM" ? "Acesso total ao painel" : lv ? permissionsFor(lv as LevelKey, matrix).map((a) => AREAS.find((x) => x.key === a)?.label).filter(Boolean).join(" · ") : "Escolha um nível em Editar");
  return (
    <>
      <PageHead title="Usuários" subtitle="Quem acessa o painel e o que cada nível pode ver." action={aba === "usuarios" ? <NewUserButton /> : undefined} />
      <nav className="mb-5 flex gap-1 border-b border-line" aria-label="Visão">
        {[["usuarios", "Usuários"], ["niveis", "Níveis de acesso"], ["comissoes", "Comissões"]].map(([k, l]) => (
          <Link key={k} href={k === "usuarios" ? "/admin/usuarios" : `/admin/usuarios?aba=${k}`} aria-current={aba === k ? "page" : undefined} className={`-mb-px border-b-2 px-4 py-2 text-sm ${aba === k ? "border-ink font-medium" : "border-transparent text-muted hover:text-ink"}`}>{l}</Link>
        ))}
      </nav>
      {aba === "comissoes" && report ? (
        <section data-commissions>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <Link href={`/admin/usuarios?aba=comissoes&mes=${shiftMonth(mes, -1)}`} className="rounded px-3 py-2 hover:bg-ink/5">‹ Mês anterior</Link>
            <strong className="px-2 font-medium first-letter:uppercase">{monthLabel(mes)}{mes === current ? " (até hoje)" : ""}</strong>
            {mes < current && <Link href={`/admin/usuarios?aba=comissoes&mes=${shiftMonth(mes, 1)}`} className="rounded px-3 py-2 hover:bg-ink/5">Próximo mês ›</Link>}
            <span className="ml-auto text-muted">Total de comissões: <strong className="font-medium text-ink" data-commission-total>{formatBRL(report.totalCommission)}</strong></span>
          </div>
          {report.rows.length === 0 ? <div className="card p-8 text-center text-sm text-muted">Nenhum usuário com comissão configurada. Em “Usuários”, clique em Editar e preencha “Comissão sobre vendas (%)”.</div> : (
            <div className="grid gap-4">
              {report.rows.map((r) => (
                <details key={r.id} className="card p-5" data-commission-user={r.name}>
                  <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-6 gap-y-1">
                    <span className="min-w-40 font-medium">{r.name}{!r.active && <span className="ml-1 text-xs text-muted">(desativado)</span>}</span>
                    <span className="text-sm text-muted">{r.count} venda(s) · {formatBRL(r.totalCents)} vendidos · {fmtCommission(r.bps)}</span>
                    <span className="ml-auto text-lg tabular-nums">{formatBRL(r.commissionCents)}</span>
                  </summary>
                  {r.sales.length > 0 ? (
                    <table className="mt-3 w-full text-sm">
                      <thead className="text-[11px] uppercase tracking-label text-muted"><tr><th className="py-1.5 text-left font-normal">Venda</th><th className="py-1.5 text-left font-normal">Cliente</th><th className="py-1.5 text-left font-normal">Fechada em</th><th className="py-1.5 text-right font-normal">Valor total</th><th className="py-1.5 text-right font-normal">Comissão</th></tr></thead>
                      <tbody className="divide-y divide-line">{r.sales.map((s) => (
                        <tr key={s.code}><td className="py-1.5" data-label="Venda">{s.code}</td><td className="py-1.5" data-label="Cliente">{s.client}</td><td className="py-1.5" data-label="Fechada em">{s.closedAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td><td className="py-1.5 text-right tabular-nums" data-label="Valor total">{formatBRL(s.totalCents)}</td><td className="py-1.5 text-right tabular-nums" data-label="Comissão">{formatBRL(s.commissionCents)}</td></tr>
                      ))}</tbody>
                    </table>
                  ) : <p className="mt-3 text-sm text-muted">Nenhuma venda fechada neste mês.</p>}
                </details>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs text-muted">Entram as vendas fechadas e ativas do mês (data de fechamento do orçamento), pelo valor total da venda. A venda é de quem aparece como “Vendedor” no orçamento; sem vendedor preenchido, vale quem criou o orçamento. Vendas canceladas saem da conta.</p>
        </section>
      ) : aba === "niveis" ? <LevelMatrixEditor initial={matrix} counts={counts} /> : (
        <>
          <div className="kpis mb-4 grid gap-3 sm:grid-cols-4">{LEVELS.map((l) => <div key={l.key} className="card p-4"><p className="label">{l.label}</p><p className="mt-1 text-xl font-medium">{counts[l.key]}</p><p className="text-xs text-muted">{l.hint}</p></div>)}</div>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted"><tr>{["Usuário", "Nível de acesso", "Situação", "Último acesso", ""].map((h) => <th key={h} className="whitespace-nowrap px-4 py-3 font-normal">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">{users.map((u) => (
                <tr key={u.id} className={u.active ? "" : "text-muted"} data-user={u.email}>
                  <td className="px-4 py-3"><span className="font-medium">{u.name}</span>{u.id === me.id && <span className="ml-1 text-xs text-muted">(você)</span>}<span className="block text-xs text-muted">{u.email}{u.phone ? ` · ${u.phone}` : ""}</span></td>
                  <td className="px-4 py-3">{u.level ? <strong className="font-medium">{u.levelLabel}</strong> : <Badge tone="warning">Sem nível</Badge>}<span className="block max-w-xs text-xs text-muted">{u.customAccess && u.level !== "ADM" ? u.permissions.map((a) => AREAS.find((x) => x.key === a)?.label).filter(Boolean).join(" · ") : areasOf(u.level)}</span>{u.salesTableId && <span className="mt-1 block text-xs">Tabela de venda: <Link className="link" href={`/admin/lojista-tabela/tabelas/${u.salesTableId}`}>{tableNames.get(u.salesTableId) ?? "—"}</Link></span>}
                    {u.commissionBps != null && <span className="mt-1 block text-xs">Comissão: <strong className="font-medium">{fmtCommission(u.commissionBps)}</strong> sobre vendas</span>}
                    {u.level !== "ADM" && (u.customAccess || u.hiddenTabs.length > 0 || u.markupIds.length > 0) && <span className="mt-1 block max-w-xs text-xs text-muted">
                      {u.customAccess && <Badge tone="warning">Acesso personalizado</Badge>}
                      {u.hiddenTabs.length > 0 && <span className="block">Abas escondidas: {u.hiddenTabs.map(tabLabel).join(", ")}</span>}
                      {u.markupIds.length > 0 && <span className="block">Markups: {u.markupIds.map((id) => markups.find((m) => m.id === id)?.name).filter(Boolean).join(", ")}</span>}
                    </span>}</td>
                  <td className="px-4 py-3">{u.active ? <Badge tone="success">Ativo</Badge> : <Badge tone="neutral">Desativado</Badge>}{u.active && u.pendingPassword && <span className="mt-1 block text-xs text-warning">Ainda não criou a senha própria</span>}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs">{dt(u.lastLoginAt)}</td>
                  <td className="px-4 py-3 text-right"><UserRowActions self={u.id === me.id} matrix={matrix} markups={markups} u={{ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null, createdAt: u.createdAt.toISOString() }} /></td>
                </tr>))}</tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted">O e-mail é o login e não pode ser trocado; para mudar, desative e crie outro usuário. Usuários desativados ficam na lista para manter o histórico.</p>
        </>
      )}
    </>
  );
}
