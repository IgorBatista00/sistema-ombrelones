/**
 * Ordem padrão das categorias nas tabelas (Lojista Tabela e PDF), por importância:
 * Ombrelones laterais → Ombrelones com LED → Ombrelones centrais → Bases e acessórios → Camping → demais.
 */
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const CATEGORY_ORDER = ["Ombrelones laterais", "Ombrelones com LED", "Ombrelones centrais", "Bases e acessórios", "Camping"] as const;
export function categoryRank(name: string | null | undefined) {
  const n = norm(name ?? "");
  if (/\blater(al|ais)\b/.test(n)) return 1;
  if (/\bled\b/.test(n)) return 2;
  if (/\bcentra(l|is)\b/.test(n)) return 3;
  if (/\bbases?\b|acessori/.test(n)) return 4;
  if (/camping/.test(n)) return 5;
  return 6;
}
