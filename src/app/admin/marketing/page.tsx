import Link from "next/link";
import { requireAdminPage } from "@/modules/auth/session";
import { PageHead } from "@/components/admin/ui";
import { marketingDashboard } from "@/modules/marketing/service";
import { MK_LABEL, MK_PERIODS, type MkPeriod } from "@/modules/marketing/rules";
import { instagramDashboard, igStatus } from "@/modules/integrations/instagram/service";
import { IG_PERMISSIONS } from "@/modules/integrations/instagram/client";
import { LINK_LABEL, MEDIA_LABEL } from "@/modules/integrations/instagram/rules";
import { AppError } from "@/lib/errors";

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


/** Gráfico de barras simples (uma série), com dica ao passar o mouse. */
function Bars({ title, slots, value, tip, first, last }: { title: string; slots: string[]; value: (s: string) => number; tip: (s: string, v: number) => string; first: string; last: string }) {
  const max = Math.max(1, ...slots.map(value));
  return (
    <section className="card mt-4 p-4" data-mk-chart>
      <h2 className="mb-3 font-medium">{title}</h2>
      <div className="flex h-40 items-end gap-[2px]" role="img" aria-label={title}>
        {slots.map((s) => {
          const v = value(s); const t = tip(s, v);
          return (
            <div key={s} className="group relative flex h-full flex-1 items-end" title={t}>
              <div className="w-full rounded-t-[4px] bg-accent transition-colors group-hover:bg-brand" style={{ height: `${v ? Math.max(3, (v / max) * 100) : 0}%` }} />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink px-2 py-1 text-[11px] text-canvas group-hover:block">{t}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted"><span>{first}</span><span>{last}</span></div>
    </section>
  );
}

const dm = (ymd?: string) => (ymd ? ymd.split("-").reverse().slice(0, 2).join("/") : "");
function daySlots(from: Date, to: Date) {
  const out: string[] = [];
  for (let t = from.getTime(); t < to.getTime(); t += 86_400_000) out.push(new Date(t - 3 * 3_600_000).toISOString().slice(0, 10));
  return out;
}

async function SiteView({ period }: { period: MkPeriod }) {
  const m = await marketingDashboard(period);
  const k = m.kpis;
  const slots: string[] = [];
  if (period === "hoje") for (let h = 0; h < 24; h++) slots.push(String(h).padStart(2, "0"));
  else slots.push(...daySlots(m.from, m.to));
  const byKey = new Map(m.daily.map((d) => [d.key, d]));
  const totalSrc = m.sources.reduce((a, s) => a + s.visitors, 0);
  const totalDev = m.devices.reduce((a, s) => a + s.visitors, 0);
  return (
    <>
      <p className="mb-4 text-xs text-muted">
        {dmy(m.from)}{period !== "hoje" && ` a ${dmy(new Date(m.to.getTime() - 1))}`} · comparado com {dmy(m.prevFrom)}{period !== "hoje" && ` a ${dmy(new Date(m.prevTo.getTime() - 1))}`}
        {m.since ? ` · contador ativo desde ${dmy(m.since)}` : " · o contador começa a registrar a partir da primeira visita"}
      </p>
      <div className="kpis grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Kpi label="Visitantes" value={fmt(k.visitors.value)} d={k.visitors.delta} hint="Pessoas diferentes por dia" />
        <Kpi label="Páginas vistas" value={fmt(k.views.value)} d={k.views.delta} />
        <Kpi label="Páginas por visitante" value={k.perVisitor.value.toLocaleString("pt-BR")} />
        <Kpi label="Cadastros" value={fmt(k.signups.value)} d={k.signups.delta} hint="Empresas que se cadastraram" />
        <Kpi label="Pedidos no site" value={fmt(k.orders.value)} d={k.orders.delta} />
        <Kpi label="Taxa de cadastro" value={k.signupRate.value == null ? "—" : `${k.signupRate.value.toLocaleString("pt-BR")}%`} hint="Cadastros ÷ visitantes" />
      </div>
      <Bars title={`Visitantes ${period === "hoje" ? "por hora" : "por dia"}`} slots={slots} value={(s) => byKey.get(s)?.visitors ?? 0}
        tip={(s, v) => `${period === "hoje" ? `${s}h` : dm(s)}: ${fmt(v)} visitante${v === 1 ? "" : "s"}, ${fmt(byKey.get(s)?.views ?? 0)} página${(byKey.get(s)?.views ?? 0) === 1 ? "" : "s"}`}
        first={period === "hoje" ? "0h" : dm(slots[0])} last={period === "hoje" ? "23h" : dm(slots.at(-1))} />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <BarList title="De onde vêm os visitantes" total={totalSrc} empty="Sem visitas neste período."
          rows={m.sources.map((s) => ({ label: SOURCE_LABEL[s.name] ?? s.name, value: s.visitors }))} />
        <BarList title="Celular ou computador" total={totalDev} empty="Sem visitas neste período."
          rows={m.devices.map((s) => ({ label: s.name[0].toUpperCase() + s.name.slice(1), value: s.visitors }))} />
        <BarList title="Páginas mais vistas" total={k.views.value} empty="Sem visitas neste período."
          rows={m.pages.map((p) => ({ label: p.label, value: p.views, sub: `${fmt(p.visitors)} visitante${p.visitors === 1 ? "" : "s"}`, href: p.path }))} />
        <BarList title="Produtos mais vistos" total={m.products.reduce((a, p) => a + p.views, 0)} empty="Nenhum produto visto neste período."
          rows={m.products.map((p) => ({ label: p.name, value: p.views, sub: p.code ?? undefined, href: p.slug ? `/produtos/${p.slug}` : undefined }))} />
      </div>

      <h2 className="mb-1 mt-10 text-lg" id="localizacao">De onde são</h2>
      <p className="mb-4 text-sm text-muted">
        Visitantes: localização aproximada pela conexão de internet (pode mostrar a cidade do provedor, não a exata), sem gravar IP
        {m.geoSince ? <> — registrada desde {new Date(m.geoSince).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</> : <> — começa a contar a partir das próximas visitas</>}.
        Clientes: endereço do CNPJ de todas as empresas cadastradas.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <BarList title="Visitantes por estado" total={m.visitorStates.reduce((a, x) => a + x.visitors, 0)} empty="Ainda sem localização registrada neste período."
          rows={m.visitorStates.map((x) => ({ label: x.name, value: x.visitors }))} />
        <BarList title="Visitantes por cidade" total={m.visitorStates.reduce((a, x) => a + x.visitors, 0)} empty="Ainda sem localização registrada neste período."
          rows={m.visitorCities.map((x) => ({ label: x.name, value: x.visitors }))} />
        <BarList title="Clientes cadastrados por estado" total={m.customerStates.reduce((a, x) => a + x.total, 0)} empty="Nenhum cliente cadastrado ainda."
          rows={m.customerStates.map((x) => ({ label: x.name, value: x.total, sub: x.novos ? `${fmt(x.novos)} novo${x.novos === 1 ? "" : "s"} no período` : undefined }))} />
        <BarList title="Clientes cadastrados por cidade" total={m.customerStates.reduce((a, x) => a + x.total, 0)} empty="Nenhum cliente cadastrado ainda."
          rows={m.customerCities.map((x) => ({ label: x.name, value: x.total }))} />
      </div>
      <p className="mt-4 text-xs text-muted">
        Dica: para saber quantas visitas vieram de uma campanha, use links com <code>?utm_source=nome</code> (ex.: <code>…/produtos?utm_source=instagram</code>). Elas aparecem com esse nome em “De onde vêm os visitantes”.
      </p>
    </>
  );
}

const IG_MSG: Record<string, [string, string]> = {
  conectado: ["success", "Instagram conectado."],
  desconectado: ["muted", "Instagram desconectado. O acesso guardado foi apagado."],
  negado: ["danger", "A conexão foi cancelada no Instagram."],
  invalido: ["danger", "Não foi possível confirmar a conexão (o link expirou). Tente de novo."],
  erro: ["danger", "A Meta recusou a conexão. Confira se a conta é Profissional, se foi adicionada como testadora no app e se você escolheu a conta do Instagram na tela de autorização."],
  pendente: ["danger", "A integração ainda não foi configurada no servidor."],
};

async function InstagramView({ period, msg, det }: { period: MkPeriod; msg?: string; det?: string }) {
  const st = await igStatus();
  const note = msg && IG_MSG[msg] ? <p className={`mb-4 rounded border px-3 py-2 text-sm ${IG_MSG[msg][0] === "success" ? "border-success/40 text-success" : IG_MSG[msg][0] === "danger" ? "border-danger/40 text-danger" : "border-line text-muted"}`} data-ig-msg>{IG_MSG[msg][1]}{det && <span className="mt-1 block text-xs opacity-80">Detalhe técnico: {det.slice(0, 300)}</span>}</p> : null;

  if (!st.configured) {
    return (
      <>{note}
        <section className="card p-5 text-sm" data-ig-setup>
          <h2 className="text-base font-medium">Configurar a conexão com o Instagram (uma vez só)</h2>
          <p className="mt-1 text-muted">O Instagram só entrega as estatísticas para um aplicativo registrado na Meta. Ele é gratuito e fica na sua conta.</p>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>A conta do Instagram precisa ser <b>Profissional</b> (Empresa ou Criador de conteúdo): no app, Configurações → Tipo de conta e ferramentas.</li>
            <li>Em <b>developers.facebook.com</b>, crie um app com o caso de uso <b>“Gerencie mensagens e conteúdo no Instagram”</b> e abra <b>API do Instagram → API setup with Unified login</b>.</li>
            <li>Na etapa do endereço de retorno (Redirect URL), cadastre: <code className="break-all rounded bg-tint px-1">{st.redirectUri}</code></li>
            <li>Na configuração do login, inclua as permissões <code className="rounded bg-tint px-1">{IG_PERMISSIONS.join(", ")}</code> e copie o número da configuração (<code className="rounded bg-tint px-1">config_id</code>, aparece na “Login URL”).</li>
            <li>Em “Funções do app → Testadores do Instagram”, adicione o <b>@ da Ombrelar</b> e aceite o convite pelo instagram.com (Configurações → Apps e sites). Assim não é preciso enviar o app para análise da Meta.</li>
            <li>No <b>Vercel</b> (Settings → Environment Variables), cadastre como <b>Sensitive</b>: {st.missing.map((m, i) => <span key={m}>{i ? ", " : ""}<code className="rounded bg-tint px-1">{m}</code></span>)}. <code className="rounded bg-tint px-1">META_APP_ID</code> e <code className="rounded bg-tint px-1">META_APP_SECRET</code> ficam em “Configurações do app → Básico” (ID do aplicativo e Chave secreta); <code className="rounded bg-tint px-1">INSTAGRAM_CONFIG_ID</code> é o config_id{st.missing.includes("APP_ENCRYPTION_KEY") ? "; a APP_ENCRYPTION_KEY é uma chave aleatória de 32 bytes em base64 (gere com openssl rand -base64 32)" : ""}. Depois, faça um novo deploy.</li>
          </ol>
          <p className="mt-3 text-xs text-muted">Somente leitura do perfil e das estatísticas. O sistema não publica nada nem lê mensagens.</p>
        </section>
      </>
    );
  }
  if (!st.connected) {
    return (
      <>{note}
        <section className="card p-6 text-center" data-ig-connect>
          <h2 className="text-lg font-medium">{st.expired ? "A conexão com o Instagram expirou" : "Conecte o Instagram da Ombrelar"}</h2>
          <p className="mx-auto mt-1 max-w-xl text-sm text-muted">Você vai entrar com o Instagram (ou o Facebook), escolher a conta da Ombrelar e autorizar a leitura do perfil e das estatísticas. Sua senha é digitada só na Meta — o sistema não vê nem guarda.</p>
          <a href="/api/admin/integracoes/instagram/conectar" className="mt-4 inline-flex h-11 items-center rounded bg-brand px-6 text-sm font-medium text-brand-ink">Conectar Instagram</a>
        </section>
      </>
    );
  }

  let d: Awaited<ReturnType<typeof instagramDashboard>>;
  try { d = await instagramDashboard(period); } catch (e) {
    const text = e instanceof AppError ? e.message : "Não foi possível carregar os dados do Instagram agora.";
    return <>{note}<p className="card p-5 text-sm text-danger" data-ig-error>{text}</p><DisconnectForm username={st.username} /></>;
  }
  const k = d.kpis;
  const slots = period === "hoje" ? [] : daySlots(d.from, d.to);
  const i = d.interactions, iTotal = i.likes + i.comments + i.shares + i.saves;
  return (
    <>{note}
      <section className="card mb-4 flex flex-wrap items-center gap-4 p-4" data-ig-profile>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {d.profile.picture ? <img src={d.profile.picture} alt="" className="h-14 w-14 rounded-full border border-line object-cover" /> : <div className="h-14 w-14 rounded-full bg-tint" />}
        <div className="min-w-0 flex-1">
          <p className="font-medium">@{d.profile.username}{d.profile.name && <span className="ml-2 text-sm text-muted">{d.profile.name}</span>}</p>
          <p className="text-sm text-muted">{d.profile.followers != null && <><b className="text-ink">{fmt(d.profile.followers)}</b> seguidores · </>}{d.profile.posts != null && <>{fmt(d.profile.posts)} publicações</>}</p>
        </div>
        <DisconnectForm username={null} />
      </section>
      <p className="mb-4 text-xs text-muted">{dmy(d.from)}{period !== "hoje" && ` a ${dmy(new Date(d.to.getTime() - 1))}`} · números do próprio Instagram (podem levar até 48 h para fechar). O Instagram guarda as estatísticas da conta só dos últimos 90 dias.</p>
      <div className="kpis grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Kpi label="Visualizações" value={fmt(k.views.value)} d={k.views.delta} hint="Vezes que o conteúdo foi visto" />
        <Kpi label="Contas alcançadas" value={fmt(k.reach.value)} d={k.reach.delta} hint="Pessoas diferentes que viram" />
        <Kpi label="Contas com interação" value={fmt(k.engaged.value)} d={k.engaged.delta} />
        <Kpi label="Interações" value={fmt(k.interactions.value)} d={k.interactions.delta} hint="Curtidas, comentários, compart. e salvos" />
        <Kpi label="Novos seguidores" value={fmt(k.follows.value)} d={k.follows.delta} hint={k.unfollows.value ? `${fmt(k.unfollows.value)} deixaram de seguir` : undefined} />
        <Kpi label="Visitas ao site" value={fmt(k.siteVisits.value)} d={k.siteVisits.delta} hint="Vindas do Instagram (contador do site)" />
      </div>
      {slots.length > 0 && (
        <Bars title="Contas alcançadas por dia" slots={slots} value={(s) => d.reachByDay[s] ?? 0} tip={(s, v) => `${dm(s)}: ${fmt(v)} contas alcançadas`} first={dm(slots[0])} last={dm(slots.at(-1))} />
      )}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <BarList title="Tipos de interação" total={iTotal} empty="Sem interações neste período."
          rows={[["Curtidas", i.likes], ["Comentários", i.comments], ["Compartilhamentos", i.shares], ["Salvamentos", i.saves]].filter(([, v]) => (v as number) > 0).map(([l, v]) => ({ label: l as string, value: v as number }))} />
        <BarList title="Cliques no perfil (link e botões)" total={d.links.reduce((a, x) => a + x.value, 0)} empty="Nenhum clique no link da bio ou nos botões neste período."
          rows={d.links.map((x) => ({ label: LINK_LABEL[x.key] ?? x.key, value: x.value }))} />
      </div>
      <section className="card mt-4 p-4" data-ig-posts>
        <h2 className="mb-3 font-medium">Publicações recentes</h2>
        {d.posts.length === 0 ? <p className="text-sm text-muted">Nenhuma publicação encontrada.</p> : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {d.posts.map((p) => (
              <li key={p.id} className="text-xs">
                <a href={p.permalink ?? "#"} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.thumb ? <img src={p.thumb} alt={p.caption || "Publicação"} loading="lazy" className="aspect-square w-full object-cover" /> : <div className="grid aspect-square place-items-center bg-tint text-muted">{MEDIA_LABEL[p.type] ?? p.type}</div>}
                </a>
                <p className="mt-1 text-muted">{MEDIA_LABEL[p.type] ?? p.type} · {new Date(p.at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
                <p className="tabular-nums">
                  {p.reach != null && <span title="Contas alcançadas">👁 {fmt(p.reach)} </span>}
                  {p.likes != null && <span title="Curtidas">♥ {fmt(p.likes)} </span>}
                  {p.comments != null && <span title="Comentários">💬 {fmt(p.comments)} </span>}
                  {p.saved != null && <span title="Salvamentos">🔖 {fmt(p.saved)}</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="mt-4 text-xs text-muted">Algumas estatísticas só aparecem para contas com 100 seguidores ou mais. Se a Meta encerrar a autorização, esta aba pede para conectar de novo.</p>
    </>
  );
}

function DisconnectForm({ username }: { username: string | null }) {
  return (
    <form action="/api/admin/integracoes/instagram/desconectar" method="post" className={username ? "mt-3" : ""}>
      <button className="text-xs text-muted underline hover:text-danger" data-ig-disconnect>Desconectar{username ? ` @${username}` : ""}</button>
    </form>
  );
}

export default async function MarketingPage({ searchParams }: { searchParams: Promise<{ periodo?: string; fonte?: string; ig?: string; det?: string }> }) {
  await requireAdminPage("DASHBOARD");
  const sp = await searchParams;
  const period: MkPeriod = (MK_PERIODS as string[]).includes(sp.periodo ?? "") ? (sp.periodo as MkPeriod) : "30d";
  const fonte = sp.fonte === "instagram" ? "instagram" : "site";
  const href = (f: string, p: MkPeriod) => `/admin/marketing?fonte=${f}&periodo=${p}`;
  return (
    <>
      <PageHead title="Marketing" subtitle={fonte === "site" ? "Acessos ao site contados pelo próprio sistema — sem cookies e sem Google. A equipe logada no painel não entra na conta." : "Estatísticas da conta do Instagram, direto da API oficial da Meta."} />
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <div className="inline-flex rounded-lg border border-line bg-white p-1" role="tablist" aria-label="Fonte dos dados" data-mk-source>
          {([["site", "Site"], ["instagram", "Instagram"]] as const).map(([f, l]) => (
            <Link key={f} href={href(f, period)} role="tab" aria-selected={fonte === f}
              className={`rounded-md px-5 py-1.5 text-sm font-medium ${fonte === f ? "bg-ink text-canvas" : "text-muted hover:text-ink"}`}>{l}</Link>
          ))}
        </div>
        <nav className="flex flex-wrap gap-2" aria-label="Período" data-mk-period>
          {MK_PERIODS.map((p) => (
            <Link key={p} href={href(fonte, p)} aria-current={period === p ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-sm ${period === p ? "border-ink bg-ink text-canvas" : "border-line bg-white hover:border-ink/50"}`}>{MK_LABEL[p]}</Link>
          ))}
        </nav>
      </div>
      {fonte === "site" ? <SiteView period={period} /> : <InstagramView period={period} msg={sp.ig} det={sp.det} />}
    </>
  );
}
