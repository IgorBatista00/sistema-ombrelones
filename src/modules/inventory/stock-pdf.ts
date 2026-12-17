import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import sharp from "sharp";
import { formatBRL } from "@/lib/money";

/** Relatório "Estoque PDF": itens em estoque com foto, quantidades, custo médio e valor — com a identidade da marca. */
export type StockPdfRow = { sku: string; code: string | null; name: string; variant: string | null; image: string | null; onHand: number; reserved: number; available: number; minQty: number; unitCostCents: number | null; estimate: boolean; valueCents: number | null };
export type StockPdfOptions = { brand: string; generatedAt: Date; logoPng: Uint8Array | null; subtitle: string; site: string; fetchImage: (url: string) => Promise<Uint8Array | null> };

const NAVY = rgb(17 / 255, 39 / 255, 80 / 255), ORANGE = rgb(1, 107 / 255, 43 / 255), MUTED = rgb(83 / 255, 108 / 255, 153 / 255);
const LINE = rgb(226 / 255, 230 / 255, 237 / 255), TINT = rgb(243 / 255, 245 / 255, 249 / 255), WHITE = rgb(1, 1, 1), OFF = rgb(248 / 255, 245 / 255, 238 / 255), RED = rgb(176 / 255, 52 / 255, 40 / 255);
const when = (d: Date) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
const int = (n: number) => n.toLocaleString("pt-BR");

export async function buildStockPdf(rows: StockPdfRow[], o: StockPdfOptions) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Estoque - ${o.brand}`); doc.setCreator(o.brand); doc.setProducer(o.brand);
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [W, H] = [841.89, 595.28], M = 28, inner = W - 2 * M;

  const ok = new Map<string, boolean>();
  const safe = (t: string, f: PDFFont) => [...t.normalize("NFC").replace(/[\r\n\t]+/g, " ").replace(/[−‐‑–—]/g, "-").replace(/[\u00a0\u202f]/g, " ").replace(/×/g, "x")].map((ch) => {
    if (!ok.has(ch)) { try { f.encodeText(ch); ok.set(ch, true); } catch { ok.set(ch, false); } }
    return ok.get(ch) ? ch : " ";
  }).join("");
  const fit = (t: string, f: PDFFont, size: number, w: number, max = 2) => {
    const words = safe(t, f).split(" ").filter(Boolean), lines: string[] = []; let cur = "";
    for (const wd of words) { const x = cur ? `${cur} ${wd}` : wd; if (f.widthOfTextAtSize(x, size) <= w) cur = x; else { if (cur) lines.push(cur); cur = wd; } }
    if (cur) lines.push(cur);
    if (lines.length > max) { const l = lines.slice(0, max); let last = l[max - 1]; while (last && f.widthOfTextAtSize(`${last}...`, size) > w) last = last.slice(0, -1); l[max - 1] = `${last}...`; return l; }
    return lines;
  };

  const logo = o.logoPng ? await doc.embedPng(o.logoPng).catch(() => null) : null;
  const images = new Map<string, PDFImage | null>();
  await Promise.all([...new Set(rows.map((r) => r.image).filter(Boolean) as string[])].map(async (url) => {
    try {
      const b = await o.fetchImage(url); if (!b) return images.set(url, null);
      images.set(url, await doc.embedJpg(await sharp(b).rotate().resize(160, 160, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 80 }).toBuffer()));
    } catch { images.set(url, null); }
  }));

  const units = rows.reduce((a, r) => a + r.onHand, 0), reserved = rows.reduce((a, r) => a + r.reserved, 0), available = rows.reduce((a, r) => a + r.available, 0);
  const total = rows.reduce((a, r) => a + (r.valueCents ?? 0), 0), noCost = rows.filter((r) => r.valueCents == null).length;

  // colunas
  const cols = [
    { t: "Foto", w: 46 }, { t: "Código", w: 92 }, { t: "Produto", w: 0 }, { t: "Físico", w: 52, r: true }, { t: "Reservado", w: 60, r: true }, { t: "Disponível", w: 62, r: true },
    { t: "Mínimo", w: 52, r: true }, { t: "Custo médio", w: 82, r: true }, { t: "Total em estoque", w: 98, r: true },
  ];
  cols[2].w = inner - cols.reduce((a, c) => a + c.w, 0);
  const xs = cols.reduce<number[]>((a, c, i) => [...a, i ? a[i - 1] + cols[i - 1].w : M], []);

  const pages: PDFPage[] = []; let page!: PDFPage, y = 0;
  const tableHead = () => {
    const h = 20; page.drawRectangle({ x: M, y: y - h, width: inner, height: h, color: TINT });
    cols.forEach((c, i) => { const t = safe(c.t.toUpperCase(), bold), tw = bold.widthOfTextAtSize(t, 7); page.drawText(t, { x: c.r ? xs[i] + c.w - 8 - tw : xs[i] + 8, y: y - 13.5, size: 7, font: bold, color: NAVY }); });
    y -= h;
  };
  const newPage = (first: boolean) => {
    page = doc.addPage([W, H]); pages.push(page);
    const band = first ? 84 : 40;
    page.drawRectangle({ x: 0, y: H - band, width: W, height: band, color: NAVY });
    page.drawRectangle({ x: 0, y: H - band - 4, width: W, height: 4, color: ORANGE });
    if (logo) { const h = first ? 26 : 16, w = (logo.width / logo.height) * h; page.drawImage(logo, { x: M, y: H - (first ? 18 : 12) - h, width: w, height: h }); }
    else page.drawText(safe(o.brand, bold), { x: M, y: H - 34, size: 18, font: bold, color: WHITE });
    const title = "Relatório de estoque";
    if (first) {
      page.drawText(title, { x: M, y: H - 64, size: 14, font: bold, color: WHITE });
      const g = safe(`Gerado em ${when(o.generatedAt)}`, font); page.drawText(g, { x: W - M - font.widthOfTextAtSize(g, 9), y: H - 30, size: 9, font, color: OFF });
      if (o.subtitle) { const s = safe(o.subtitle, font); page.drawText(s, { x: W - M - font.widthOfTextAtSize(s, 8.5), y: H - 46, size: 8.5, font, color: OFF }); }
      y = H - band - 4 - 14;
      // resumo
      const boxes: [string, string, boolean][] = [["Produtos em estoque", int(rows.length), false], ["Unidades (físico)", int(units), false], ["Reservado / disponível", `${int(reserved)} / ${int(available)}`, false], ["Valor total do estoque", formatBRL(total), true]];
      const bw = (inner - 3 * 10) / 4;
      boxes.forEach(([l, v, hi], i) => {
        const x = M + i * (bw + 10);
        page.drawRectangle({ x, y: y - 50, width: bw, height: 50, color: hi ? NAVY : WHITE, borderColor: hi ? NAVY : LINE, borderWidth: 0.8 });
        if (hi) page.drawRectangle({ x, y: y - 50, width: 4, height: 50, color: ORANGE });
        page.drawText(safe(l.toUpperCase(), bold), { x: x + 12, y: y - 17, size: 7, font: bold, color: hi ? OFF : MUTED });
        page.drawText(safe(v, bold), { x: x + 12, y: y - 38, size: 15, font: bold, color: hi ? WHITE : NAVY });
      });
      y -= 64;
    } else {
      const t = safe(`${title} · ${when(o.generatedAt)}`, bold); page.drawText(t, { x: W - M - bold.widthOfTextAtSize(t, 9.5), y: H - 26, size: 9.5, font: bold, color: WHITE });
      y = H - band - 4 - 12;
    }
    tableHead();
  };
  newPage(true);

  const rowH = 44;
  rows.forEach((r, idx) => {
    if (y - rowH < M + 40) newPage(false);
    if (idx % 2 === 1) page.drawRectangle({ x: M, y: y - rowH, width: inner, height: rowH, color: rgb(0.985, 0.988, 0.994) });
    page.drawLine({ start: { x: M, y: y - rowH }, end: { x: M + inner, y: y - rowH }, thickness: 0.5, color: LINE });
    const img = r.image ? images.get(r.image) : null, box = rowH - 10;
    if (img) { const s = Math.min(box / img.width, box / img.height), w = img.width * s, h = img.height * s; page.drawImage(img, { x: xs[0] + 5 + (box - w) / 2, y: y - 5 - box + (box - h) / 2, width: w, height: h }); }
    else page.drawRectangle({ x: xs[0] + 5, y: y - 5 - box, width: box, height: box, color: OFF, borderColor: LINE, borderWidth: 0.5 });
    page.drawText(safe(r.sku, bold), { x: xs[1] + 8, y: y - 18, size: 8.5, font: bold, color: NAVY });
    if (r.code && r.code !== r.sku) page.drawText(safe(r.code, font), { x: xs[1] + 8, y: y - 29, size: 7.5, font, color: MUTED });
    const nl = fit(r.name, bold, 9, cols[2].w - 16, 2);
    nl.forEach((ln, i) => page.drawText(ln, { x: xs[2] + 8, y: y - 17 - i * 11, size: 9, font: bold, color: NAVY }));
    if (r.variant) page.drawText(safe(fit(r.variant, font, 7.5, cols[2].w - 16, 1)[0] ?? "", font), { x: xs[2] + 8, y: y - 17 - nl.length * 11, size: 7.5, font, color: MUTED });
    const num = (i: number, t: string, f = font, color = NAVY, size = 9) => { const s = safe(t, f), tw = f.widthOfTextAtSize(s, size); page.drawText(s, { x: xs[i] + cols[i].w - 8 - tw, y: y - 22, size, font: f, color }); };
    num(3, int(r.onHand), bold); num(4, int(r.reserved), font, r.reserved ? NAVY : MUTED); num(5, int(r.available), bold); num(6, int(r.minQty), font, r.minQty && r.onHand < r.minQty ? RED : MUTED);
    num(7, r.unitCostCents == null ? "-" : `${formatBRL(r.unitCostCents)}${r.estimate ? "*" : ""}`);
    num(8, r.valueCents == null ? "sem custo" : formatBRL(r.valueCents), bold, r.valueCents == null ? RED : NAVY, 9.5);
    y -= rowH;
  });

  // linha de totais
  if (y - 34 < M + 40) newPage(false);
  page.drawRectangle({ x: M, y: y - 30, width: inner, height: 30, color: NAVY });
  page.drawRectangle({ x: M, y: y - 30, width: 4, height: 30, color: ORANGE });
  page.drawText(safe(`TOTAL · ${int(rows.length)} produto(s)`, bold), { x: M + 14, y: y - 19, size: 9, font: bold, color: WHITE });
  const tnum = (i: number, t: string, size = 9.5) => { const s = safe(t, bold), tw = bold.widthOfTextAtSize(s, size); page.drawText(s, { x: xs[i] + cols[i].w - 8 - tw, y: y - 19.5, size, font: bold, color: WHITE }); };
  tnum(3, int(units)); tnum(4, int(reserved)); tnum(5, int(available)); tnum(8, formatBRL(total), 11);
  y -= 42;
  const notes = [
    "Valor de cada produto = quantidade física x custo médio ponderado (custo da compra + IPI + frete e despesas rateados).",
    rows.some((r) => r.estimate) ? "* Sem compra registrada no sistema: custo do cadastro do produto." : "",
    noCost ? `${noCost} produto(s) sem custo cadastrado não entram no valor total.` : "",
  ].filter(Boolean);
  notes.forEach((n, i) => { if (y - 12 < M + 20) newPage(false); page.drawText(safe(n, font), { x: M, y: y - i * 11, size: 7.5, font, color: MUTED }); });

  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M - 6 }, end: { x: W - M, y: M - 6 }, thickness: 0.5, color: LINE });
    p.drawText(safe(`${o.brand}  |  ${o.site.replace(/^https?:\/\//, "")}  |  uso interno`, font), { x: M, y: M - 18, size: 7.5, font, color: MUTED });
    const t = `Página ${i + 1} de ${pages.length}`; p.drawText(safe(t, font), { x: W - M - font.widthOfTextAtSize(t, 7.5), y: M - 18, size: 7.5, font, color: MUTED });
  });
  return doc.save();
}
