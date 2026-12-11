import { formatKg, formatMm } from "@/lib/money";

/** Textos do catálogo do WhatsApp Business — só com dados cadastrados no produto (nada inventado). */
export interface WaProductInput {
  name: string;
  code: string | null;
  description: string | null;
  color: string | null;
  heightMm: number | null;
  lengthMm: number | null;
  diameterMm: number | null;
  depthMm: number | null;
  frameMaterial: string | null;
  openingType: string | null;
  coverFeatures: string | null;
  weightG: number | null;
  warranty: string | null;
  variants: { sizeLabel: string | null; color: string | null; finish: string | null }[];
}

const OPENING: Record<string, string> = { MANIVELA: "Manivela", MANUAL: "Manual", ALAVANCA: "Alavanca", AUTOMATICA: "Automática", OUTRO: "Outro" };
export const WA_DESC_MAX = 1000; // cabe com folga no campo de descrição do item
const uniq = (a: (string | null | undefined)[]) => [...new Set(a.map((s) => s?.trim()).filter((s): s is string => !!s))];

export function waSpecs(p: WaProductInput): [string, string][] {
  const rows: [string, string | null][] = [
    ["Diâmetro / largura", formatMm(p.diameterMm)],
    ["Altura", formatMm(p.heightMm)],
    ["Comprimento", formatMm(p.lengthMm)],
    ["Profundidade", formatMm(p.depthMm)],
    ["Estrutura", p.frameMaterial],
    ["Abertura", p.openingType ? OPENING[p.openingType] ?? null : null],
    ["Cobertura", p.coverFeatures],
    ["Cor / acabamento", p.color],
    ["Peso", formatKg(p.weightG)],
    ["Garantia", p.warranty],
  ];
  return rows.filter((r): r is [string, string] => !!r[1] && r[1] !== "—");
}

export function waDescription(p: WaProductInput): string {
  const parts: string[] = [];
  const specs = waSpecs(p).map(([k, v]) => `• ${k}: ${v}`);
  const sizes = uniq(p.variants.map((v) => v.sizeLabel));
  const colors = uniq(p.variants.flatMap((v) => [v.color, v.finish]));
  const opts = [sizes.length > 1 ? `• Tamanhos: ${sizes.join(", ")}` : null, colors.length > 1 ? `• Cores: ${colors.join(", ")}` : null].filter(Boolean) as string[];
  const tail = "Peça seu orçamento por aqui: informe o modelo, a quantidade e o CEP de entrega.";
  const fixed = [specs.length ? specs.join("\n") : null, opts.length ? opts.join("\n") : null, tail].filter(Boolean).join("\n\n");
  let text = (p.description ?? "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  const room = WA_DESC_MAX - fixed.length - 2;
  if (text.length > room) text = room > 40 ? text.slice(0, room - 1).replace(/\s+\S*$/, "") + "…" : "";
  if (text) parts.push(text);
  parts.push(fixed);
  return parts.join("\n\n");
}

export const waFileName = (code: string | null, name: string, n = 0) =>
  `${(code || name).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "produto"}${n ? `-${n + 1}` : ""}-whatsapp.jpg`;
