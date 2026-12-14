import type { IgInsight } from "./client";

const DAY = 86_400_000;
/** Quebra [from, to) em pedaços de no máximo 30 dias (limite seguro da API de estatísticas). */
export function chunks(from: Date, to: Date, maxDays = 30): [number, number][] {
  const out: [number, number][] = [];
  for (let a = from.getTime(); a < to.getTime(); a += maxDays * DAY) {
    const b = Math.min(to.getTime(), a + maxDays * DAY);
    out.push([Math.floor(a / 1000), Math.floor(b / 1000)]);
  }
  return out;
}

/** Soma os totais de cada métrica entre os pedaços. */
export function sumTotals(responses: { data: IgInsight[] }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of responses) for (const m of r.data ?? []) out[m.name] = (out[m.name] ?? 0) + (m.total_value?.value ?? 0);
  return out;
}

/** Soma por valor de dimensão (ex.: follow_type → FOLLOWER / NON_FOLLOWER). */
export function sumBreakdown(responses: { data: IgInsight[] }[], metric: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of responses) for (const m of r.data ?? []) {
    if (m.name !== metric) continue;
    for (const b of m.total_value?.breakdowns ?? []) for (const x of b.results ?? []) {
      const k = x.dimension_values.join(" / ");
      out[k] = (out[k] ?? 0) + (x.value ?? 0);
    }
  }
  return out;
}

/** Série diária → { "AAAA-MM-DD": valor }. O Instagram fecha o dia no horário do Pacífico: end_time é o início
 *  do dia seguinte (ex.: 08:00 UTC), então o valor pertence ao dia anterior a end_time. */
export function seriesByDay(responses: { data: IgInsight[] }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of responses) for (const m of r.data ?? []) for (const v of m.values ?? []) {
    if (!v.end_time) continue;
    const day = new Date(new Date(v.end_time).getTime() - DAY - 8 * 3_600_000).toISOString().slice(0, 10);
    out[day] = (out[day] ?? 0) + (v.value ?? 0);
  }
  return out;
}

export const LINK_LABEL: Record<string, string> = {
  BOOK_NOW: "Botão Agendar", CALL: "Botão Ligar", DIRECTION: "Botão Como chegar", EMAIL: "Botão E-mail",
  INSTANT_EXPERIENCE: "Experiência instantânea", TEXT: "Botão Mensagem", UNDEFINED: "Link da bio",
};

/** Token precisa ser renovado? (vence em menos de 10 dias e já tem mais de 1 dia) */
export function needsRefresh(expiresAt: Date, issuedAt: Date, now = new Date()) {
  return expiresAt.getTime() - now.getTime() < 10 * DAY && now.getTime() - issuedAt.getTime() > DAY && expiresAt.getTime() > now.getTime();
}

export const MEDIA_LABEL: Record<string, string> = { IMAGE: "Foto", VIDEO: "Vídeo", CAROUSEL_ALBUM: "Carrossel", REELS: "Reels", FEED: "Post", STORY: "Story" };
