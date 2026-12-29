"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PainelData } from "./data";

/**
 * Painel: visão geral em uma tela. Tema e paleta ficam neste navegador (cada TV/computador escolhe o seu);
 * a meta do mês fica no sistema. Atualiza sozinho a cada minuto e mantém a sessão viva (TV).
 */
type Palette = { name: string; a: string; b: string; c: string; aDark: string };
const PALETTES: Record<string, Palette> = {
  ombrelar: { name: "Ombrelar", a: "#112750", b: "#FF6B2B", c: "#8FA3C8", aDark: "#5B7BC0" },
  oceano: { name: "Oceano", a: "#0E4D64", b: "#2FA4C7", c: "#9FD3E3", aDark: "#2C7A99" },
  salvia: { name: "Sálvia", a: "#3F5E4B", b: "#8DB596", c: "#D2B48C", aDark: "#5F8A6E" },
  mono: { name: "Mono", a: "#1F2937", b: "#6B7280", c: "#C4C9D1", aDark: "#E5E7EB" },
};
const CH_LABEL = { direto: "Vendas diretas", site: "Site", ml: "Mercado Livre" } as const;
const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brlShort = (c: number) => { const v = c / 100; return v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : v >= 1e3 ? `R$ ${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : brl(c); };
const mLabel = (k: string) => `${MES[+k.slice(5, 7) - 1]}/${k.slice(2, 4)}`;
const dBr = (iso: string) => iso.split("-").reverse().join("/");

function useStored<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(initial);
  useEffect(() => { try { const s = localStorage.getItem(key); if (s) setV(s as T); } catch { /* sem armazenamento */ } }, [key]);
  return [v, (n: T) => { setV(n); try { localStorage.setItem(key, n); } catch { /* ignora */ } }];
}

function Delta({ now, prev, money }: { now: number | null; prev: number | null; money?: boolean }) {
  if (now == null || prev == null) return null;
  if (!prev) return <span className="pt-muted text-xs">sem base no período anterior</span>;
  const p = ((now - prev) / prev) * 100, up = p >= 0;
  return (
    <span className="text-xs" title={`Período anterior: ${money ? brl(prev) : prev.toLocaleString("pt-BR")}`}>
      <span className={`mr-1 inline-flex items-center rounded-full px-1.5 py-0.5 font-medium ${up ? "pt-up" : "pt-down"}`}>{up ? "▲" : "▼"} {Math.abs(p).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span>
      <span className="pt-muted">vs. período anterior</span>
    </span>
  );
}

function Card({ title, children, className = "", action }: { title: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={`pt-card flex min-h-0 flex-col rounded-2xl p-4 ${className}`}>
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2"><h2 className="pt-muted text-[11px] font-medium uppercase tracking-[0.12em]">{title}</h2>{action}</div>
      <div className="pt-body min-h-0 flex-1">{children}</div>
    </section>
  );
}

/** Tamanho real do elemento (para os gráficos ocuparem o espaço do quadro). */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Faturamento mês a mês: área empilhada por canal, com linha-guia e valores ao passar o mouse. */
function RevenueChart({ data, pal }: { data: PainelData["monthly"]; pal: Palette }) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, size] = useSize<HTMLDivElement>();
  const W = Math.max(280, size.w || 720), H = Math.max(90, size.h || 220), P = { l: 4, r: 4, t: 10, b: 22 };
  const max = Math.max(1, ...data.map((d) => d.total));
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / Math.max(1, data.length - 1);
  const y = (v: number) => H - P.b - (v / max) * (H - P.t - P.b);
  const layer = (f: (d: PainelData["monthly"][number]) => number, base: (d: PainelData["monthly"][number]) => number) => {
    const top = data.map((d, i) => `${x(i)},${y(base(d) + f(d))}`);
    const bot = data.map((d, i) => `${x(i)},${y(base(d))}`).reverse();
    return `M${top.join("L")}L${bot.join("L")}Z`;
  };
  const h = hover != null ? data[hover] : null;
  return (
    <div className="flex h-full min-h-[200px] flex-col lg:min-h-0">
    <div ref={box} className="relative min-h-0 flex-1">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="absolute inset-0 h-full w-full" role="img" aria-label="Faturamento por mês e canal" onMouseLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1={P.l} x2={W - P.r} y1={y(max * f)} y2={y(max * f)} className="pt-grid" strokeWidth="1" />)}
        <path d={layer((d) => d.direto, () => 0)} fill={pal.a} opacity="0.9" />
        <path d={layer((d) => d.site, (d) => d.direto)} fill={pal.b} opacity="0.85" />
        <path d={layer((d) => d.ml, (d) => d.direto + d.site)} fill={pal.c} opacity="0.85" />
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} className="pt-guide" strokeWidth="1.5" strokeDasharray="3 3" />}
        {data.map((d, i) => (W / data.length < 52 && (data.length - 1 - i) % 2 === 1) ? null : <text key={d.month} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} className="pt-axis" fontSize="11">{mLabel(d.month)}</text>)}
        {data.map((d, i) => <rect key={`h${d.month}`} x={x(i) - (W / data.length) / 2} y={0} width={W / data.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />)}
      </svg>
      {h && (
        <div className="pt-tip pointer-events-none absolute top-0 z-10 rounded-lg px-3 py-2 text-xs shadow-lg" style={{ left: `clamp(0px, calc(${(x(hover!) / W) * 100}% - 90px), calc(100% - 180px))`, width: 180 }}>
          <p className="mb-1 font-medium">{mLabel(h.month)} · {brl(h.total)}</p>
          {(["direto", "site", "ml"] as const).map((k, i) => <p key={k} className="flex justify-between gap-2"><span><i className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: [pal.a, pal.b, pal.c][i] }} />{CH_LABEL[k]}</span><span>{brlShort(h[k])}</span></p>)}
          <p className="pt-muted mt-1">{h.count} venda(s)</p>
        </div>
      )}
    </div>
      <div className="mt-2 flex shrink-0 flex-wrap gap-4 text-xs">{(["direto", "site", "ml"] as const).map((k, i) => <span key={k} className="pt-muted inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: [pal.a, pal.b, pal.c][i] }} />{CH_LABEL[k]}</span>)}</div>
    </div>
  );
}

/** Meta do mês: semicírculo com o realizado, a projeção pelo ritmo atual e a meta (guardada neste navegador). */
function GoalGauge({ month, pal, goal, canEdit }: { month: PainelData["month"]; pal: Palette; goal: number | null; canEdit: boolean }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const [goalTxt, setGoalTxt] = useState(goal ? (goal / 100).toLocaleString("pt-BR") : "");
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const n = goalTxt.trim() ? Math.round(Number(goalTxt.replace(/\./g, "").replace(",", ".")) * 100) : null;
    const r = await fetch("/api/admin/painel/meta", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ month: month.key, cents: n }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { setErr("Não foi possível salvar a meta."); return; }
    setEdit(false); router.refresh();
  }
  goal = goal ?? 0;
  const proj = month.day ? Math.round((month.revenue / month.day) * month.days) : 0;
  const pct = goal ? Math.min(1, month.revenue / goal) : 0;
  const R = 80, C = Math.PI * R;
  return (
    <div className="flex h-full flex-col items-center justify-center">
      <svg viewBox="0 0 200 112" className="min-h-0 w-full max-w-[230px] flex-1" role="img" aria-label={goal ? `${Math.round(pct * 100)}% da meta` : "Meta não definida"}>
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" className="pt-track" strokeWidth="16" strokeLinecap="round" />
        {pct > 0 && <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke={pal.b} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} style={{ transition: "stroke-dasharray .8s ease" }} />}
        <text x="100" y="86" textAnchor="middle" fontSize="26" fontWeight="600" className="pt-text">{goal ? `${Math.round((month.revenue / goal) * 100)}%` : "—"}</text>
        <text x="100" y="106" textAnchor="middle" fontSize="10" className="pt-axis">{goal ? "da meta do mês" : canEdit ? "defina a meta" : "meta não definida"}</text>
      </svg>
      <dl className="mt-1 grid w-full shrink-0 grid-cols-3 gap-2 text-center text-xs">
        <div><dt className="pt-muted">Realizado</dt><dd className="font-medium">{brlShort(month.revenue)}</dd></div>
        <div title="Faturamento até hoje ÷ dias corridos × dias do mês"><dt className="pt-muted">Projeção</dt><dd className="font-medium">{brlShort(proj)}</dd></div>
        <div><dt className="pt-muted">Meta</dt><dd className="font-medium">{goal ? brlShort(goal) : "—"}</dd></div>
      </dl>
      {edit ? (
        <form className="mt-2 flex w-full shrink-0 gap-2" onSubmit={save}>
          <input autoFocus inputMode="decimal" placeholder="Ex.: 150.000" value={goalTxt} onChange={(e) => setGoalTxt(e.target.value.replace(/[^\d.,]/g, ""))} className="pt-input h-9 min-w-0 flex-1 rounded-lg px-3 text-sm" aria-label="Meta do mês em reais" />
          <button disabled={busy} className="h-9 rounded-lg px-3 text-sm font-medium text-white disabled:opacity-60" style={{ background: pal.a }}>{busy ? "…" : "OK"}</button>
        </form>
      ) : canEdit ? <button type="button" onClick={() => setEdit(true)} className="pt-muted mt-2 shrink-0 text-xs underline underline-offset-2 hover:opacity-80" data-pt-goal>{goal ? "Alterar meta" : "Definir meta do mês"}</button> : null}
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
      <p className="pt-muted mt-0.5 shrink-0 text-[10px]">Dia {month.day} de {month.days}</p>
    </div>
  );
}

function Heatmap({ grid, pal }: { grid: number[][]; pal: Palette }) {
  const max = Math.max(1, ...grid.flat());
  const total = grid.flat().reduce((a, b) => a + b, 0);
  let best = { d: 0, h: 0, n: -1 };
  grid.forEach((row, d) => row.forEach((n, h) => { if (n > best.n) best = { d, h, n }; }));
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-x-auto">
        <div className="pt-heat grid h-full min-w-[480px] gap-[3px] lg:min-w-0" style={{ gridTemplateColumns: "30px repeat(24, minmax(0, 1fr))", gridTemplateRows: "14px repeat(7, minmax(12px, 1fr))" }}>
          <span />
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="pt-axis text-center text-[10px]">{h % 3 === 0 ? `${h}h` : ""}</span>)}
          {grid.map((row, d) => [
            <span key={`l${d}`} className="pt-axis self-center text-[11px]">{DOW[d]}</span>,
            ...row.map((n, h) => <span key={`${d}-${h}`} title={`${DOW[d]} ${h}h–${h + 1}h · ${n} visita(s)`} className="pt-cell min-h-[12px] rounded-[3px]" style={n ? { background: pal.b, opacity: 0.15 + 0.85 * (n / max) } : undefined} />),
          ])}
        </div>
      </div>
      <p className="pt-muted mt-2 shrink-0 truncate text-xs">{total ? <>Horário com mais visitas: <b className="pt-text font-medium">{DOW[best.d]}, {best.h}h às {best.h + 1}h</b> · {total.toLocaleString("pt-BR")} visita(s) no período</> : "Nenhuma visita registrada no período."}</p>
    </div>
  );
}

const REFRESH_MS = 60_000, PING_MS = 6 * 60 * 60_000;

export function Painel({ d, goal, canEditGoal, tv, name, periodLabel, periods, current }: { d: PainelData; goal: number | null; canEditGoal: boolean; tv: boolean; name: string; periodLabel: string; periods: readonly (readonly [string, string])[]; current: string }) {
  const router = useRouter();
  const [updated, setUpdated] = useState<Date | null>(null);
  useEffect(() => { setUpdated(new Date()); }, [d]);
  // atualiza sozinho a cada minuto (pausa com a aba escondida) e renova a sessão (a TV não desloga)
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") router.refresh(); };
    const ping = () => { fetch("/api/admin/painel/ping", { method: "POST" }).catch(() => {}); };
    ping();
    const a = setInterval(tick, REFRESH_MS), b = setInterval(ping, PING_MS);
    return () => { clearInterval(a); clearInterval(b); };
  }, [router]);
  const fullscreen = () => { const el = document.documentElement; if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); else el.requestFullscreen?.().catch(() => {}); };
  const [theme, setTheme] = useStored<"claro" | "escuro">("painel:tema", "claro");
  const [palKey, setPalKey] = useStored<string>("painel:paleta", "ombrelar");
  const [settings, setSettings] = useState(false);
  const base = PALETTES[palKey] ?? PALETTES.ombrelar;
  const pal = theme === "escuro" ? { ...base, a: base.aDark } : base; // no escuro a cor principal clareia para aparecer
  const hello = useMemo(() => { const h = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(new Date())); return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"; }, []);
  const k = d.kpis;
  const totalCh = d.channels.reduce((a, c) => a + c.cents, 0);
  const chColor = { direto: pal.a, site: pal.b, ml: pal.c } as Record<string, string>;
  // rosca dos canais
  let acc = 0; const R = 54, C = 2 * Math.PI * R;
  return (
    <div className={`painel-x ${theme === "escuro" ? "pt-dark" : ""} relative -mx-4 -my-5 px-4 py-5 md:-m-10 md:p-5`} data-painel>
      <style>{`
        .painel-x{--bg:#f6f4ef;--card:#fff;--line:#e6e8ee;--text:#112750;--muted:#5b6b8c;--cell:#eef0f4;background:var(--bg);color:var(--text)}
        .painel-x.pt-dark{--bg:#0d1424;--card:#151e33;--line:#26314a;--text:#eef2fa;--muted:#93a1bd;--cell:#1d2740}
        .painel-x .pt-card{background:var(--card);border:1px solid var(--line)}
        .painel-x .pt-muted{color:var(--muted)} .painel-x .pt-text{fill:var(--text);color:var(--text)}
        .painel-x .pt-axis{fill:var(--muted);color:var(--muted)} .painel-x .pt-grid{stroke:var(--line)} .painel-x .pt-guide{stroke:var(--muted)}
        .painel-x .pt-track{stroke:var(--cell)} .painel-x .pt-cell{background:var(--cell)}
        .painel-x .pt-tip{background:var(--card);border:1px solid var(--line);color:var(--text)}
        .painel-x .pt-input{background:var(--bg);border:1px solid var(--line);color:var(--text)}
        .painel-x .pt-up{background:rgba(22,163,74,.12);color:#15803d} .painel-x.pt-dark .pt-up{color:#4ade80}
        .painel-x .pt-down{background:rgba(220,38,38,.12);color:#b91c1c} .painel-x.pt-dark .pt-down{color:#f87171}
        .painel-x .pt-row:hover{background:var(--bg)}
        .painel-x .pt-chip{border:1px solid var(--line)} .painel-x .pt-chip[aria-current="true"]{background:var(--text);color:var(--card);border-color:var(--text)}
              .painel-x .pt-main{display:grid;gap:12px;margin-top:12px;grid-template-columns:minmax(0,1fr)}
        .painel-x .pt-main>section{min-height:260px}
        @media (min-width:768px){.painel-x .pt-main{grid-template-columns:repeat(2,minmax(0,1fr))}.painel-x .pt-wide{grid-column:span 2}}
        /* tela cheia: tudo numa tela só, sem rolar (computador com pelo menos 1024 × 600) */
        @media (min-width:1024px) and (min-height:600px){
          .painel-x{height:100dvh;overflow:hidden;display:flex;flex-direction:column}
          .painel-x .pt-main{flex:1;min-height:0;grid-template-columns:repeat(12,minmax(0,1fr));grid-template-rows:minmax(0,1fr) minmax(0,1fr)}
          .painel-x .pt-main>section{min-height:0}
          .painel-x .pt-main>.pt-c6{grid-column:span 6}.painel-x .pt-main>.pt-c5{grid-column:span 5}.painel-x .pt-main>.pt-c4{grid-column:span 4}.painel-x .pt-main>.pt-c3{grid-column:span 3}
        }
      `}</style>

      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-sans text-xl font-medium leading-tight">{tv ? "Ombrelar · Painel de vendas" : `${hello}, ${name.split(" ")[0]}`} <span className="pt-muted ml-1 align-middle text-[10px] font-medium uppercase tracking-[0.14em]" title="Atualiza sozinho a cada minuto"><i className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-green-500 align-middle" />ao vivo{updated ? ` · ${updated.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}` : ""}</span></h1>
          <p className="pt-muted text-xs">{periodLabel}: {dBr(d.period.de)} a {dBr(d.period.ate)} · comparado com {dBr(d.period.prevDe)} a {dBr(d.period.prevAte)}</p>
        </div>
        <div className="relative flex flex-wrap items-center gap-1.5">
          {periods.map(([key, label]) => <Link key={key} href={`?dias=${key}`} aria-current={current === key ? "true" : undefined} className="pt-chip rounded-full px-2.5 py-1 text-xs">{label}</Link>)}
          <button type="button" onClick={fullscreen} className="pt-chip rounded-full px-2.5 py-1 text-xs" title="Tela cheia (TV)" data-pt-full>⛶ Tela cheia</button>
          <button type="button" onClick={() => setSettings((s) => !s)} aria-expanded={settings} className="pt-chip rounded-full px-2.5 py-1 text-xs" data-pt-settings>⚙ Aparência</button>
          {settings && (
            <div className="pt-card absolute right-0 top-full z-30 mt-2 w-[min(92vw,420px)] space-y-3 rounded-2xl p-4 text-sm shadow-xl" data-pt-settings-panel>
              <div className="flex items-center gap-2"><span className="pt-muted w-14 text-xs">Tema</span>
                {(["claro", "escuro"] as const).map((t) => <button key={t} type="button" onClick={() => setTheme(t)} aria-current={theme === t ? "true" : undefined} className="pt-chip rounded-full px-3 py-1 text-xs capitalize">{t}</button>)}
              </div>
              <div className="flex flex-wrap items-center gap-2"><span className="pt-muted w-14 text-xs">Paleta</span>
                {Object.entries(PALETTES).map(([key, p]) => (
                  <button key={key} type="button" onClick={() => setPalKey(key)} aria-current={palKey === key ? "true" : undefined} className="pt-chip inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs">
                    <span className="flex">{[p.a, p.b, p.c].map((c) => <i key={c} className="-ml-1 inline-block h-3.5 w-3.5 rounded-full border border-white first:ml-0" style={{ background: c }} />)}</span>{p.name}
                  </button>
                ))}
              </div>
              <p className="pt-muted text-xs">Tema e paleta ficam salvos só neste navegador (cada TV ou computador escolhe o seu).</p>
              {tv && <button type="button" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }).catch(() => {}); window.location.assign("/entrar?next=/admin/painel"); }} className="pt-chip rounded-full px-3 py-1 text-xs" data-pt-logout>Sair deste usuário</button>}
            </div>
          )}
        </div>
      </header>

      <div className="mt-3 grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { t: "Faturamento", v: brl(k.revenue), delta: <Delta now={k.revenue} prev={k.prevRevenue} money /> },
          { t: "Vendas", v: k.orders.toLocaleString("pt-BR"), delta: <Delta now={k.orders} prev={k.prevOrders} /> },
          { t: "Ticket médio", v: brl(k.ticket), delta: <Delta now={k.ticket} prev={k.prevTicket} money /> },
          k.visitors != null ? { t: "Visitantes no site", v: k.visitors.toLocaleString("pt-BR"), delta: <Delta now={k.visitors} prev={k.prevVisitors} /> } : { t: "Clientes que compraram", v: k.buyers.toLocaleString("pt-BR"), delta: <Delta now={k.buyers} prev={k.prevBuyers} /> },
        ].map((c) => (
          <div key={c.t} className="pt-card rounded-2xl px-4 py-3" data-pt-kpi>
            <p className="pt-muted text-[11px] font-medium uppercase tracking-[0.12em]">{c.t}</p>
            <p className="mt-1 font-sans text-xl font-medium tabular-nums">{c.v}</p>
            <div className="mt-1 truncate">{c.delta}</div>
          </div>
        ))}
      </div>

      <div className="pt-main">
        <Card title="Faturamento · últimos 12 meses" className="pt-c6 pt-wide"><RevenueChart data={d.monthly} pal={pal} /></Card>
        <Card title={`Meta de ${MES[+d.month.key.slice(5, 7) - 1]}`} className="pt-c3"><GoalGauge month={d.month} pal={pal} goal={goal} canEdit={canEditGoal} /></Card>
        <Card title="Vendas por canal" className="pt-c3">
          <div className="flex h-full flex-col items-center justify-center gap-3">
            <svg viewBox="0 0 140 140" className="min-h-0 w-full max-w-[120px] flex-1 -rotate-90" role="img" aria-label="Participação dos canais">
              <circle cx="70" cy="70" r={R} fill="none" className="pt-track" strokeWidth="18" />
              {totalCh > 0 && d.channels.map((c) => { const len = (c.cents / totalCh) * C; const el = <circle key={c.key} cx="70" cy="70" r={R} fill="none" stroke={chColor[c.key]} strokeWidth="18" strokeDasharray={`${Math.max(0, len - 2)} ${C}`} strokeDashoffset={-acc} />; acc += len; return el; })}
            </svg>
            <ul className="w-full shrink-0 space-y-1.5 text-xs">
              {d.channels.map((c) => (
                <li key={c.key} className="flex items-center justify-between gap-2" title={`${brl(c.cents)} · ${c.count} venda(s)`}><span className="inline-flex min-w-0 items-center gap-2"><i className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: chColor[c.key] }} /><span className="truncate">{c.label}</span></span><span className="shrink-0 tabular-nums"><b className="font-medium">{(c.shareBps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</b> <span className="pt-muted">· {brlShort(c.cents)}</span></span></li>
              ))}
            </ul>
          </div>
        </Card>
        <Card title="Visitas ao site · dia e hora" className="pt-c5 pt-wide">{d.heatmap ? <Heatmap grid={d.heatmap} pal={pal} /> : <p className="pt-muted text-sm">Sem acesso aos dados de visitas.</p>}</Card>
        <Card title="Últimas vendas" className="pt-c4">
          {d.recent.length ? (
            <ul className="-mx-2 h-full overflow-hidden">
              {d.recent.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <Link href={r.href} className="pt-row flex items-center gap-2.5 rounded-lg px-2 py-1.5">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[9px] font-semibold text-white" style={{ background: chColor[r.channel] }}>{r.channel === "ml" ? "ML" : r.channel === "site" ? "Site" : "Dir"}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{r.who}</span><span className="pt-muted block truncate text-[11px]">{CH_LABEL[r.channel]} · {r.ref}</span></span>
                    <span className="text-right"><span className="block text-xs font-medium tabular-nums">{brlShort(r.cents)}</span><span className="pt-muted block text-[11px]">{new Date(r.when).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" })}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="pt-muted text-sm">Nenhuma venda no período.</p>}
        </Card>
        <Card title="Mais vendidos" className="pt-c3">
          {d.top.length ? (
            <ol className="h-full space-y-2 overflow-hidden">
              {d.top.slice(0, 6).map((t, i) => { const max = d.top[0].cents || 1; return (
                <li key={t.code + t.name} title={`${t.name} · ${brl(t.cents)} · ${t.quantity} un.`}>
                  <div className="flex items-baseline justify-between gap-2 text-xs"><span className="min-w-0 truncate"><span className="pt-muted mr-1.5 tabular-nums">{i + 1}</span>{t.name}</span><span className="shrink-0 font-medium tabular-nums">{brlShort(t.cents)}</span></div>
                  <div className="pt-cell mt-1 h-1.5 overflow-hidden rounded-full"><div className="h-full rounded-full" style={{ width: `${(t.cents / max) * 100}%`, background: pal.b }} /></div>
                </li>
              ); })}
            </ol>
          ) : <p className="pt-muted text-sm">Nenhuma venda no período.</p>}
        </Card>
      </div>
    </div>
  );
}
