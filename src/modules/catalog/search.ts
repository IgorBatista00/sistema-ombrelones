/**
 * Busca da loja — regras puras (testáveis).
 * Ignora acentos e maiúsculas ("aco" acha "Aço"), aceita várias palavras (todas precisam aparecer)
 * e plural simples ("madeiras" acha "madeira").
 */

const FROM = "áàâãäåéèêëíìîïóòôõöúùûüçñ";
const TO = "aaaaaaeeeeiiiiooooouuuucn";
/** Mesmo mapa usado no SQL (translate), para o texto do banco e a busca baterem. */
export const SQL_TRANSLATE = { from: FROM, to: TO };

export function normalizeSearch(s: string): string {
  return s.toLowerCase().replace(/[^\s]/g, (ch) => { const i = FROM.indexOf(ch); return i >= 0 ? TO[i] : ch; });
}

const STOP = new Set(["de", "da", "do", "das", "dos", "e", "em", "com", "para", "pra", "a", "o", "as", "os", "um", "uma"]);

/** Termos da busca: sem acento, sem palavras vazias, plural simples reduzido. Máx. 6 termos. */
export function searchTerms(q: string): string[] {
  const terms = normalizeSearch(q)
    .replace(/[^a-z0-9,.\s]/g, " ") // hífen e símbolos viram espaço ("guarda-sóis" → "guarda", "sois")
    .split(/\s+/)
    .map((t) => t.replace(/^[,.]+|[,.]+$/g, ""))
    .filter((t) => t.length >= 2 && !STOP.has(t));
  return [...new Set(terms)].slice(0, 6);
}

/**
 * Formas aceitas para cada palavra (singular e plural), para "central" achar "centrais" e vice-versa.
 * Cada palavra da busca precisa bater em pelo menos uma das suas formas.
 */
export function termForms(t: string): string[] {
  const f = new Set([t]);
  if (/^[a-z]{3,}$/.test(t)) {
    const s = singular(t);
    f.add(s);
    if (s.endsWith("al") || s.endsWith("el") || s.endsWith("ol")) f.add(s.slice(0, -1) + "is"); // central → centrais
    if (s.endsWith("m")) f.add(s.slice(0, -1) + "ns"); // jardim → jardins
    if (s.endsWith("ao")) { f.add(s.slice(0, -2) + "oes"); f.add(s.slice(0, -2) + "aes"); } // botão → botões
  }
  return [...f];
}

/** Plural simples do português (só palavras; números e códigos ficam como estão). */
export function singular(t: string): string {
  if (!/^[a-z]{4,}$/.test(t) || !t.endsWith("s")) return t;
  if (t.endsWith("ois")) return t.slice(0, -3) + "ol"; // sóis → sol
  if (t.endsWith("ais")) return t.slice(0, -3) + "al"; // centrais → central
  if (t.endsWith("eis")) return t.slice(0, -3) + "el"; // móveis → movel
  if (t.endsWith("oes") || t.endsWith("aes")) return t.slice(0, -3) + "ao"; // botões → botao
  if (t.endsWith("ns")) return t.slice(0, -2) + "m"; // jardins → jardim
  if (/(r|z|l)es$/.test(t)) return t.slice(0, -2); // luzes → luz
  return t.slice(0, -1); // madeiras → madeira (e "madeira" continua achando "madeiras")
}

/** Palavras-chave do cadastro: separadas por vírgula, sem repetição, sem espaços sobrando. */
export function cleanTags(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of raw.split(/[,;\n]+/)) {
    const v = t.trim().replace(/\s+/g, " ");
    if (!v) continue;
    const k = normalizeSearch(v);
    if (seen.has(k)) continue;
    seen.add(k); out.push(v);
  }
  return out.length ? out.join(", ").slice(0, 500) : null;
}
