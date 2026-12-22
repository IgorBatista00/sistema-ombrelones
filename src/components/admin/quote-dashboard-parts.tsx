import Link from "next/link";
import type { ReactNode } from "react";
import { formatBRL } from "@/lib/money";
import { InfoTip } from "@/components/admin/ui";

/** Sub-abas da área de Orçamentos. */
export function QuoteTabs({ current }: { current: "lista" | "dashboard" }) {
  const tab = (href: string, label: string, on: boolean) => (
    <Link href={href} aria-current={on ? "page" : undefined} className={`-mb-px border-b-2 px-4 py-2.5 text-sm ${on ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}>{label}</Link>
  );
  return <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="Orçamentos" data-quote-tabs>{tab("/admin/orcamentos", "Lista", current === "lista")}{tab("/admin/orcamentos/dashboard", "Dashboard", current === "dashboard")}</nav>;
}

export const pct = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: d })}%`);
const compact = (c: number) => { const v = c / 100; return v >= 1e6 ? `${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : v >= 1e3 ? `${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil` : v.toLocaleString("pt-BR", { maximumFractionDigits: 0 }); };
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const monthLabel = (k: string) => { const [y, m] = k.split("-"); return `${MES[+m - 1]}/${y.slice(2)}`; };

export function Section({ title, hint, children, id, action, info }: { title: string; hint?: string; children: ReactNode; id?: string; action?: ReactNode; info?: ReactNode }) {
  return (
    <section className="card relative mt-6 p-5" aria-labelledby={id} data-dash-section={id}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div><h2 id={id} className="font-sans text-lg font-medium">{title}</h2>{hint && <p className="text-xs text-muted">{hint}</p>}</div><div className="flex items-center gap-2">{action}{info && <InfoTip title={title}>{info}</InfoTip>}</div>
      </div>
      {children}
    </section>
  );
}

/** Vendas por mês: colunas com o valor ao passar o mouse (e o maior mês rotulado). */
export function MonthBars({ data }: { data: { key: string; value: number; orders: number }[] }) {
  if (!data.length) return <p className="py-8 text-center text-sm text-muted">Nenhuma venda no período.</p>;
  const max = Math.max(...data.map((d) => d.value)) || 1, top = data.reduce((b, d, i) => (d.value > data[b].value ? i : b), 0);
  return (
    <div className="overflow-x-auto">
      <div className="flex h-56 min-w-full items-end gap-1 border-b border-line pt-6" style={{ minWidth: data.length * 34 }} role="img" aria-label="Vendas por mês">
        {data.map((d, i) => (
          <div key={d.key} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            {i === top && <span className="mb-1 text-[11px] tabular-nums text-ink">{compact(d.value)}</span>}
            <div className="w-full max-w-[28px] rounded-t bg-[#112750] transition-opacity group-hover:opacity-80" style={{ height: d.value > 0 ? `${Math.max(2, (d.value / max) * 100)}%` : 0 }} />
            <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded border border-line bg-white px-2 py-1 text-xs shadow group-hover:block">
              <b className="font-medium">{monthLabel(d.key)}</b> · {formatBRL(d.value)} · {d.orders} venda(s)
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-1" style={{ minWidth: data.length * 34 }}>{data.map((d) => <span key={d.key} className="flex-1 pt-1 text-center text-[11px] text-muted">{monthLabel(d.key)}</span>)}</div>
    </div>
  );
}

/** Ranking em barras horizontais (valor em R$ ou contagem). */
export function BarList({ rows, money = true, limit = 10, empty = "Sem dados no período." }: { rows: { label: string; value: number; sub?: string }[]; money?: boolean; limit?: number; empty?: string }) {
  if (!rows.length) return <p className="py-4 text-sm text-muted">{empty}</p>;
  const shown = rows.slice(0, limit), max = Math.max(...shown.map((r) => r.value)) || 1, total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <ul className="space-y-2.5">
      {shown.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate" title={r.label}>{r.label}</span><span className="shrink-0 tabular-nums">{money ? formatBRL(r.value) : r.value.toLocaleString("pt-BR")} <span className="text-xs text-muted">· {pct(total ? (r.value / total) * 100 : 0)}</span></span></div>
          <div className="mt-1 h-2 rounded bg-tint"><div className="h-2 rounded bg-[#FF6B2B]" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          {r.sub && <p className="mt-0.5 text-[11px] text-muted">{r.sub}</p>}
        </li>
      ))}
      {rows.length > limit && <li className="text-xs text-muted">+ {rows.length - limit} outro(s)</li>}
    </ul>
  );
}

export function AbcBadge({ cls }: { cls: "A" | "B" | "C" }) {
  const tone = cls === "A" ? "bg-[#112750] text-white" : cls === "B" ? "bg-[#FF6B2B]/15 text-ink" : "bg-tint text-muted";
  return <span className={`inline-grid h-6 w-6 place-items-center rounded text-xs font-semibold ${tone}`} aria-label={`Classe ${cls}`}>{cls}</span>;
}

/** Faixa de resumo da curva ABC: quantos itens somam quanto do total. */
export function AbcStrip({ s, noun }: { s: Record<"A" | "B" | "C", { count: number; share: number }>; noun: string }) {
  const n = s.A.count + s.B.count + s.C.count;
  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-3">
      {(["A", "B", "C"] as const).map((k) => (
        <div key={k} className="flex items-center gap-3 rounded border border-line p-3">
          <AbcBadge cls={k} />
          <p className="text-sm"><b className="font-medium">{s[k].count} {noun}</b> <span className="text-muted">({pct(n ? (s[k].count / n) * 100 : 0, 0)} do total)</span><br /><span className="text-xs text-muted">somam {pct(s[k].share * 100)} do valor vendido</span></p>
        </div>
      ))}
    </div>
  );
}
