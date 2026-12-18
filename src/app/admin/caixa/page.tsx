import { requireAdminPage } from "@/modules/auth/session";
import { cashOverview } from "@/modules/finance/cash";
import { kindLabel } from "@/modules/finance/cash-rules";
import { formatBRL } from "@/lib/money";
import { PageHead, Stat } from "@/components/admin/ui";
import { AccountButton, ArchiveButton, BalanceButton } from "@/components/admin/cash-client";

export const metadata = { title: "Caixa" };

const dt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const ago = (d: Date) => { const days = Math.floor((Date.now() - d.getTime()) / 86_400_000); return days <= 0 ? "hoje" : days === 1 ? "ontem" : `há ${days} dias`; };

export default async function CaixaPage() {
  await requireAdminPage("FINANCE");
  const { accounts, totalCents, oldest } = await cashOverview();
  const active = accounts.filter((a) => a.active), archived = accounts.filter((a) => !a.active);
  const stale = oldest && Date.now() - oldest.getTime() > 7 * 86_400_000;
  const row = (a: (typeof accounts)[number]) => {
    const prev = a.history[1];
    const diff = prev ? a.balanceCents - prev.balanceCents : null;
    const info = [a.bank, a.agency && `ag. ${a.agency}`, a.accountNumber && `c/c ${a.accountNumber}`].filter(Boolean).join(" · ");
    return (
      <li key={a.id} className={`p-4 sm:p-5 ${a.active ? "" : "opacity-70"}`} data-account={a.name}>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
            <p className="font-medium">{a.name} <span className="ml-1 text-xs font-normal text-muted">{kindLabel(a.kind)}</span></p>
            {info && <p className="text-xs text-muted">{info}</p>}
            {a.notes && <p className="mt-0.5 text-xs text-muted">{a.notes}</p>}
          </div>
          <div className="sm:text-right">
            <p className={`text-xl tabular-nums ${a.balanceCents < 0 ? "text-danger" : ""}`} data-balance-value>{formatBRL(a.balanceCents)}</p>
            <p className="text-xs text-muted">atualizado {ago(a.balanceAt)} · {dt(a.balanceAt)}{diff ? <> · <span className={diff > 0 ? "text-success" : "text-danger"}>{diff > 0 ? "+" : "−"}{formatBRL(Math.abs(diff))}</span></> : null}</p>
          </div>
          <div className="flex w-full items-center gap-4 sm:w-auto">
            {a.active && <BalanceButton account={a} />}
            <AccountButton account={a} />
            <ArchiveButton account={a} />
          </div>
        </div>
        {a.history.length > 1 && (
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer text-muted">Histórico de saldos ({a.history.length}{a.history.length === 12 ? "+" : ""})</summary>
            <table className="mt-2 w-full max-w-xl tabular-nums">
              <tbody className="divide-y divide-line">
                {a.history.map((h, i) => { const d = a.history[i + 1] ? h.balanceCents - a.history[i + 1].balanceCents : null; return (
                  <tr key={h.id}><td className="py-1 pr-3 text-muted">{dt(h.createdAt)}</td><td className="py-1 pr-3 text-right">{formatBRL(h.balanceCents)}</td>
                    <td className={`py-1 pr-3 text-right ${d == null || d === 0 ? "text-muted" : d > 0 ? "text-success" : "text-danger"}`}>{d == null || d === 0 ? "—" : `${d > 0 ? "+" : "−"}${formatBRL(Math.abs(d))}`}</td>
                    <td className="py-1 pr-3 text-muted">{h.note ?? ""}</td><td className="py-1 text-muted">{h.actor}</td></tr>
                ); })}
              </tbody>
            </table>
          </details>
        )}
      </li>
    );
  };
  return (
    <>
      <PageHead title="Caixa" subtitle="Saldos das suas contas bancárias e do dinheiro em espécie, informados por você" action={<AccountButton />} />
      <div className="kpis grid gap-4 sm:grid-cols-3 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1 [&>*:first-child]:border-l-4 [&>*:first-child]:border-l-brand" data-cash-kpis>
        <Stat label="Saldo total em caixa" value={<span className={totalCents < 0 ? "text-danger" : ""}>{formatBRL(totalCents)}</span>} hint={`Soma de ${active.length} conta(s) ativa(s)`} />
        <Stat label="Contas" value={active.length} hint={archived.length ? `${archived.length} arquivada(s), fora do total` : "Nenhuma arquivada"} />
        <Stat label="Saldo mais antigo" value={oldest ? ago(oldest) : "—"} hint={oldest ? (stale ? "Há saldo com mais de 7 dias: vale conferir no extrato" : `Informado em ${dt(oldest)}`) : undefined} />
      </div>
      <h2 className="label mb-3 mt-8">Contas</h2>
      {active.length ? <ul className="card divide-y divide-line">{active.map(row)}</ul>
        : <div className="card p-8 text-center text-sm text-muted">Nenhuma conta cadastrada. Clique em “Nova conta” e informe o valor que há nela hoje.</div>}
      {archived.length > 0 && <>
        <h2 className="label mb-3 mt-8">Arquivadas</h2>
        <ul className="card divide-y divide-line">{archived.map(row)}</ul>
      </>}
    </>
  );
}
