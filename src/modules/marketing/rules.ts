/** Regras puras do contador de acessos (sem banco). */

export const BOT_RE = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp\/|preview|headless|lighthouse|pingdom|uptime|curl|wget|python|axios|node-fetch|vercel/i;
export const isBot = (ua: string) => !ua || BOT_RE.test(ua);

export function deviceOf(ua: string): "celular" | "tablet" | "computador" {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android/i.test(ua)) return "celular";
  return "computador";
}

const RULES: [RegExp, string][] = [
  [/(^|\.)google\./, "google"],
  [/(^|\.)(bing|duckduckgo|yahoo|ecosia)\./, "outros buscadores"],
  [/(^|\.)(instagram\.com|l\.instagram\.com)$/, "instagram"],
  [/(^|\.)(facebook\.com|fb\.com|m\.facebook\.com|l\.facebook\.com)$/, "facebook"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "whatsapp"],
  [/(^|\.)(mercadolivre\.com\.br|mercadolibre\.com)$/, "mercado livre"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)(tiktok\.com)$/, "tiktok"],
];

/** Origem da visita: utm_source (links de campanha) > site de onde veio > direto. */
export function sourceOf(referrer: string | null | undefined, utmSource: string | null | undefined, ownHost: string): { source: string; refHost: string | null } {
  const utm = utmSource?.trim().toLowerCase().replace(/[^a-z0-9 ._-]/g, "").slice(0, 40);
  let host: string | null = null;
  try { host = referrer ? new URL(referrer).hostname.toLowerCase().replace(/^www\./, "") : null; } catch { host = null; }
  const own = ownHost.toLowerCase().replace(/^www\./, "");
  if (utm) return { source: utm === "ig" ? "instagram" : utm === "fb" ? "facebook" : utm === "wa" || utm === "zap" ? "whatsapp" : utm, refHost: host };
  if (!host) return { source: "direto", refHost: null };
  if (host === own || host === "localhost") return { source: "interno", refHost: host };
  for (const [re, name] of RULES) if (re.test(host)) return { source: name, refHost: host };
  return { source: "outros sites", refHost: host };
}

/** Caminho limpo (sem parâmetros), só páginas da loja. null = não contar. */
export function cleanPath(p: unknown): string | null {
  if (typeof p !== "string" || !p.startsWith("/") || p.length > 300) return null;
  const path = p.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (/^\/(admin|api|_next|minha-conta\/senha)/.test(path)) return null;
  return path.slice(0, 200);
}

export const productSlugOf = (path: string) => /^\/produtos\/([^/]+)$/.exec(path)?.[1] ?? null;

/** Dia de Brasília (UTC−3) no formato AAAA-MM-DD. */
export const spDay = (d: Date) => new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

export type MkPeriod = "hoje" | "7d" | "30d" | "mes" | "mes-passado";
export const MK_PERIODS: MkPeriod[] = ["hoje", "7d", "30d", "mes", "mes-passado"];
export const MK_LABEL: Record<MkPeriod, string> = { hoje: "Hoje", "7d": "Últimos 7 dias", "30d": "Últimos 30 dias", mes: "Mês atual", "mes-passado": "Mês passado" };

/** Início do dia (00:00 de Brasília) em UTC. */
const spMidnight = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d, 3));

/** Intervalo [from, to) do período e o período anterior de mesmo tamanho, para comparação. */
export function mkRange(p: MkPeriod, now = new Date()) {
  const br = new Date(now.getTime() - 3 * 3_600_000);
  const y = br.getUTCFullYear(), m = br.getUTCMonth(), d = br.getUTCDate();
  const tomorrow = spMidnight(y, m, d + 1);
  let from: Date, to: Date, prevFrom: Date, prevTo: Date;
  if (p === "mes" || p === "mes-passado") {
    const off = p === "mes" ? 0 : -1;
    from = spMidnight(y, m + off, 1);
    to = p === "mes" ? tomorrow : spMidnight(y, m, 1);
    prevFrom = spMidnight(y, m + off - 1, 1);
    // compara com o mesmo número de dias do mês anterior (mês atual parcial × início do mês anterior)
    prevTo = p === "mes" ? new Date(Math.min(spMidnight(y, m + off, 1).getTime(), prevFrom.getTime() + (to.getTime() - from.getTime()))) : spMidnight(y, m + off, 1);
  } else {
    const days = p === "hoje" ? 1 : p === "7d" ? 7 : 30;
    to = tomorrow;
    from = spMidnight(y, m, d + 1 - days);
    prevTo = from;
    prevFrom = spMidnight(y, m, d + 1 - 2 * days);
  }
  return { from, to, prevFrom, prevTo };
}

/** Variação % entre o período e o anterior (null quando não dá para comparar). */
export const delta = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);
