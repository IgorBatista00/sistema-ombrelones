"use client";
import { useState } from "react";
import { formatBRL } from "@/lib/money";

type Row = { month: string; direto: number; site: number; ml: number; total: number; count: number };
const SERIES = [
  { key: "direto", label: "Vendas diretas", color: "#112750" },
  { key: "site", label: "Site", color: "#FF6B2B" },
  { key: "ml", label: "Mercado Livre", color: "#6E8BC0" },
] as const;
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const label = (k: string, long = false) => { const [y, m] = k.split("-"); return long ? `${MES[+m - 1]}/${y}` : `${MES[+m - 1]}${m === "01" ? `/${y.slice(2)}` : ""}`; };
const compact = (c: number) => { const v = c / 100; return v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : v >= 1e3 ? `R$ ${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil` : `R$ ${v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`; };
const pctChange = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);
const fmtPct = (p: number) => `${p > 0 ? "+" : ""}${p.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Escala "redonda" do eixo: 1, 2, 2,5 ou 5 × 10^n acima do maior mês. */
function niceMax(v: number) {
  if (v <= 0) return 100_00;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((s) => s * p >= v) ?? 10) * p;
}

export function RevenueEvolution({ rows }: { rows: Row[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(...rows.map((r) => r.total)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const last = rows.length - 1;
  const cur = rows[last], prev = rows[last - 1];
  const yoy = rows.length > 12 ? rows[last - 12] : null;
  const best = rows.reduce((a, r) => (r.total > a.total ? r : a), rows[0]);
  const closed = rows.slice(0, -1).filter((r) => r.total > 0);
  const avg = closed.length ? Math.round(closed.reduce((a, r) => a + r.total, 0) / closed.length) : 0;
  const h = hover != null ? rows[hover] : null;

  return (
    <div>
      <dl className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-muted">Mês atual (até hoje)</dt><dd className="text-lg tabular-nums">{formatBRL(cur.total)}</dd></div>
        <div><dt className="text-xs text-muted">Mês anterior</dt><dd className="text-lg tabular-nums">{prev ? formatBRL(prev.total) : "—"}</dd></div>
        <div><dt className="text-xs text-muted">Média dos meses fechados</dt><dd className="text-lg tabular-nums">{formatBRL(avg)}</dd></div>
        <div><dt className="text-xs text-muted">Melhor mês</dt><dd className="text-lg tabular-nums">{best.total ? `${formatBRL(best.total)} · ${label(best.month, true)}` : "—"}</dd></div>
      </dl>

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {SERIES.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />{s.label}</span>)}
        <button type="button" onClick={() => setTable((t) => !t)} className="link ml-auto">{table ? "Ver gráfico" : "Ver tabela"}</button>
      </div>

      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums" data-revenue-table>
            <thead><tr className="text-left text-xs text-muted"><th className="py-1.5 pr-3 font-normal">Mês</th>{SERIES.map((s) => <th key={s.key} className="py-1.5 pr-3 text-right font-normal">{s.label}</th>)}<th className="py-1.5 pr-3 text-right font-normal">Total</th><th className="py-1.5 text-right font-normal">vs. mês anterior</th></tr></thead>
            <tbody>
              {rows.map((r, i) => { const ch = i ? pctChange(r.total, rows[i - 1].total) : null; return (
                <tr key={r.month} className="border-t border-line"><td className="py-1.5 pr-3">{label(r.month, true)}{i === last ? " (parcial)" : ""}</td>{SERIES.map((s) => <td key={s.key} className="py-1.5 pr-3 text-right">{formatBRL(r[s.key])}</td>)}<td className="py-1.5 pr-3 text-right font-medium">{formatBRL(r.total)}</td><td className="py-1.5 text-right text-muted">{ch == null ? "—" : fmtPct(ch)}</td></tr>
              ); })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative" data-revenue-chart>
          <div className="flex">
            <div className="relative h-64 w-16 shrink-0 text-right text-[11px] text-muted" aria-hidden>
              {ticks.map((t) => <span key={t} className="absolute right-2 -translate-y-1/2 tabular-nums" style={{ bottom: `${(t / max) * 100}%`, transform: "translateY(50%)" }}>{compact(t)}</span>)}
            </div>
            <div className="relative h-64 flex-1 border-b border-ink/30" role="img" aria-label={`Faturamento mensal: ${rows.map((r) => `${label(r.month, true)} ${formatBRL(r.total)}`).join("; ")}`} onMouseLeave={() => setHover(null)}>
              {ticks.slice(1).map((t) => <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(t / max) * 100}%` }} aria-hidden />)}
              <div className="absolute inset-0 flex items-end gap-1 px-1 sm:gap-2">
                {rows.map((r, i) => (
                  <div key={r.month} className="relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} data-month={r.month}>
                    <div className={`flex w-full max-w-12 flex-col-reverse gap-[2px] transition-opacity ${hover != null && hover !== i ? "opacity-50" : ""}`} style={{ height: `${(r.total / max) * 100}%` }}>
                      {SERIES.filter((s) => r[s.key] > 0).map((s, j, arr) => (
                        <div key={s.key} style={{ flexGrow: r[s.key], flexBasis: 0, background: s.color, minHeight: 2, opacity: i === last ? 0.75 : 1 }} className={j === arr.length - 1 ? "rounded-t-[4px]" : ""} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {h && hover != null && (
                <div className="pointer-events-none absolute top-0 z-10 w-56 rounded border border-line bg-canvas p-3 text-xs shadow-lg"
                  style={{ left: `${((hover + 0.5) / rows.length) * 100}%`, transform: `translateX(${hover > rows.length / 2 ? "-105%" : "5%"})` }} data-revenue-tip>
                  <p className="mb-1.5 font-medium">{label(h.month, true)}{hover === last ? " · parcial" : ""}</p>
                  {SERIES.map((s) => <p key={s.key} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />{s.label}<span className="ml-auto tabular-nums">{formatBRL(h[s.key])}</span></p>)}
                  <p className="mt-1.5 flex border-t border-line pt-1.5 font-medium">Total<span className="ml-auto tabular-nums">{formatBRL(h.total)}</span></p>
                  <p className="text-muted">{h.count} venda(s){hover > 0 && pctChange(h.total, rows[hover - 1].total) != null ? ` · ${fmtPct(pctChange(h.total, rows[hover - 1].total)!)} vs. mês anterior` : ""}</p>
                </div>
              )}
            </div>
          </div>
          <div className="ml-16 flex gap-1 px-1 pt-1.5 text-[11px] text-muted sm:gap-2" aria-hidden>
            {rows.map((r, i) => { const k = last - i, mob = rows.length > 12 ? 4 : rows.length > 6 ? 2 : 1, desk = rows.length > 12 ? 2 : 1;
              return <span key={r.month} className={`min-w-0 flex-1 overflow-visible whitespace-nowrap text-center ${k % mob ? "invisible" : ""} ${k % desk ? "" : "sm:visible"} ${i === last ? "font-medium text-ink" : ""}`}>{rows.length > 12 ? `${label(r.month, true).slice(0, 4)}${r.month.slice(2, 4)}` : label(r.month)}</span>; })}
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">
        Barras empilhadas por canal, com as mesmas regras do faturamento por canal: vendas diretas pela data de fechamento; site com pedidos confirmados ou pagos; Mercado Livre pelo valor dos produtos, sem tarifas. O mês atual (barra mais clara) ainda está em andamento.
        {yoy && yoy.total > 0 ? ` Comparado ao mesmo mês do ano passado: ${fmtPct(pctChange(cur.total, yoy.total)!)}.` : ""}
      </p>
    </div>
  );
}
