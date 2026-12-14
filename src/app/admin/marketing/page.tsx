import Link from "next/link";
import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { marketingDashboard } from "@/modules/marketing/service";
import { MK_LABEL, MK_PERIODS, type MkPeriod } from "@/modules/marketing/rules";

export const metadata = { title: "Marketing" };
export const dynamic = "force-dynamic";

const fmt = (v: number) => v.toLocaleString("pt-BR");
const dmy = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const SOURCE_LABEL: Record<string, string> = { google: "Google", direto: "Direto (digitou o endereço ou link salvo)", instagram: "Instagram", facebook: "Facebook", whatsapp: "WhatsApp", "mercado livre": "Mercado Livre", youtube: "YouTube", linkedin: "LinkedIn", tiktok: "TikTok", "outros buscadores": "Outros buscadores (Bing etc.)", "outros sites": "Outros sites" };

function Delta({ d }: { d: number | null }) {
  if (d == null) return <span className="text-xs text-muted">sem base de comparação</span>;
  const up = d > 0, flat = d === 0;
  return <span className={`text-xs ${flat ? "text-muted" : up ? "text-success" : "text-danger"}`}>{flat ? "=" : up ? "▲" : "▼"} {Math.abs(d).toLocaleString("pt-BR")}% <span className="text-muted">vs. período anterior</span></span>;
}

function Kpi({ label, value, d, hint }: { label: string; value: string; d?: number | null; hint?: string }) {
  return (
    <div className="card p-4" data-mk-kpi={label}>
      <p className="text-xs uppercase tracking-label text-muted">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums">{value}</p>
      {d !== undefined && <Delta d={d} />}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function BarList({ title, rows, total, empty }: { title: string; rows: { label: string; value: number; sub?: string; href?: string }[]; total: number; empty: string }) {
  return (
    <section className="card p-4" data-mk-list={title}>
      <h2 className="mb-3 font-medium">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-muted">{empty}</p> : (
        <ul className="grid gap-2.5">
          {rows.map((r, i) => (
            <li key={i} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{r.href ? <Link href={r.href} className="hover:underline" target="_blank">{r.label}</Link> : r.label}{r.sub && <span className="ml-1 text-xs text-muted">{r.sub}</span>}</span>
                <span className="shrink-0 tabular-nums">{fmt(r.value)}{total > 0 && <span className="ml-1.5 text-xs text-muted">{Math.round((r.value / total) * 100)}%</span>}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-tint"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${total ? Math.max(2, (r.value / total) * 100) : 0}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function MarketingPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  await requireAdminPage("DASHBOARD");
  const sp = await searchParams;
  const period: MkPeriod = (MK_PERIODS as string[]).includes(sp.periodo ?? "") ? (sp.periodo as MkPeriod) : "30d";
  const m = await marketingDashboard(period);
  const k = m.kpis;
  const maxDay = Math.max(1, ...m.daily.map((d) => d.visitors));
  // eixo completo (dias/horas sem acesso aparecem zerados)
  const slots: string[] = [];
  if (period === "hoje") for (let h = 0; h < 24; h++) slots.push(String(h).padStart(2, "0"));
  else for (let t = m.from.getTime(); t < m.to.getTime(); t += 86_400_000) slots.push(new Date(t - 3 * 3_600_000).toISOString().slice(0, 10));
  const byKey = new Map(m.daily.map((d) => [d.key, d]));
  const totalSrc = m.sources.reduce((a, s) => a + s.visitors, 0);
  const totalDev = m.devices.reduce((a, s) => a + s.visitors, 0);
  const totalViews = k.views.value;

  return (
    <>
      <PageHead title="Marketing" subtitle="Acessos ao site contados pelo próprio sistema — sem cookies e sem Google. A equipe logada no painel não entra na conta." />
      <nav className="mb-5 flex flex-wrap gap-2" aria-label="Período" data-mk-period>
        {MK_PERIODS.map((p) => (
          <Link key={p} href={`/admin/marketing?periodo=${p}`} aria-current={period === p ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${period === p ? "border-ink bg-ink text-canvas" : "border-line bg-white hover:border-ink/50"}`}>{MK_LABEL[p]}</Link>
        ))}
      </nav>
      <p className="mb-4 text-xs text-muted">
        {dmy(m.from)}{period !== "hoje" && ` a ${dmy(new Date(m.to.getTime() - 1))}`} · comparado com {dmy(m.prevFrom)}{period !== "hoje" && ` a ${dmy(new Date(m.prevTo.getTime() - 1))}`}
        {m.since ? ` · contador ativo desde ${dmy(m.since)}` : " · o contador começa a registrar a partir da primeira visita"}
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Kpi label="Visitantes" value={fmt(k.visitors.value)} d={k.visitors.delta} hint="Pessoas diferentes por dia" />
        <Kpi label="Páginas vistas" value={fmt(k.views.value)} d={k.views.delta} />
        <Kpi label="Páginas por visitante" value={k.perVisitor.value.toLocaleString("pt-BR")} />
        <Kpi label="Cadastros" value={fmt(k.signups.value)} d={k.signups.delta} hint="Empresas que se cadastraram" />
        <Kpi label="Pedidos no site" value={fmt(k.orders.value)} d={k.orders.delta} />
        <Kpi label="Taxa de cadastro" value={k.signupRate.value == null ? "—" : `${k.signupRate.value.toLocaleString("pt-BR")}%`} hint="Cadastros ÷ visitantes" />
      </div>

      <section className="card mt-4 p-4" data-mk-chart>
        <h2 className="mb-3 font-medium">Visitantes {period === "hoje" ? "por hora" : "por dia"}</h2>
        <div className="flex h-40 items-end gap-[2px]" role="img" aria-label={`Visitantes ${period === "hoje" ? "por hora" : "por dia"}`}>
          {slots.map((s) => {
            const d = byKey.get(s); const v = d?.visitors ?? 0;
            const tip = `${period === "hoje" ? `${s}h` : s.split("-").reverse().join("/")}: ${fmt(v)} visitante${v === 1 ? "" : "s"}, ${fmt(d?.views ?? 0)} página${(d?.views ?? 0) === 1 ? "" : "s"}`;
            return (
              <div key={s} className="group relative flex h-full flex-1 items-end" title={tip}>
                <div className="w-full rounded-t-[4px] bg-accent transition-colors group-hover:bg-brand" style={{ height: `${v ? Math.max(3, (v / maxDay) * 100) : 0}%` }} />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink px-2 py-1 text-[11px] text-canvas group-hover:block">{tip}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted">
          <span>{period === "hoje" ? "0h" : slots[0]?.split("-").reverse().slice(0, 2).join("/")}</span>
          <span>{period === "hoje" ? "23h" : slots.at(-1)?.split("-").reverse().slice(0, 2).join("/")}</span>
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <BarList title="De onde vêm os visitantes" total={totalSrc} empty="Sem visitas neste período."
          rows={m.sources.map((s) => ({ label: SOURCE_LABEL[s.name] ?? s.name, value: s.visitors }))} />
        <BarList title="Celular ou computador" total={totalDev} empty="Sem visitas neste período."
          rows={m.devices.map((s) => ({ label: s.name[0].toUpperCase() + s.name.slice(1), value: s.visitors }))} />
        <BarList title="Páginas mais vistas" total={totalViews} empty="Sem visitas neste período."
          rows={m.pages.map((p) => ({ label: p.label, value: p.views, sub: `${fmt(p.visitors)} visitante${p.visitors === 1 ? "" : "s"}`, href: p.path }))} />
        <BarList title="Produtos mais vistos" total={m.products.reduce((a, p) => a + p.views, 0)} empty="Nenhum produto visto neste período."
          rows={m.products.map((p) => ({ label: p.name, value: p.views, sub: p.code ?? undefined, href: p.slug ? `/produtos/${p.slug}` : undefined }))} />
      </div>
      <p className="mt-4 text-xs text-muted">
        Dica: para saber quantas visitas vieram de uma campanha, use links com <code>?utm_source=nome</code> (ex.: <code>…/produtos?utm_source=instagram</code>). Elas aparecem com esse nome em “De onde vêm os visitantes”.
      </p>
    </>
  );
}
