import "server-only";
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import sharp from "sharp";
import QRCode from "qrcode";
import { formatBRL } from "@/lib/money";

/** Tabela "Lojista" em PDF com a identidade da marca: logo, azul-marinho, laranja, contatos e link do site. */
export type LojistaPdfRow = { category?: string; code: string; name: string; variant: string | null; description: string | null; image: string | null; priceCents: number; ipiPct?: number; url: string | null };
export type LojistaPdfKit = { name: string; code: string; description: string; parts: { name: string; qty: number; image: string | null }[]; priceCents: number; ipiPct?: number; url: string | null };
export type LojistaPdfOptions = {
  kits?: LojistaPdfKit[];
  brand: string; title: string; generatedAt: Date; logoPng: Uint8Array | null;
  contacts: { phone: string | null; whatsapp: string | null; email: string | null; instagram: string | null; site: string; address: string | null };
  note?: string; fetchImage: (url: string) => Promise<Uint8Array | null>;
};

const NAVY = rgb(17 / 255, 39 / 255, 80 / 255), ORANGE = rgb(1, 107 / 255, 43 / 255), MUTED = rgb(83 / 255, 108 / 255, 153 / 255);
const LINE = rgb(226 / 255, 230 / 255, 237 / 255), TINT = rgb(243 / 255, 245 / 255, 249 / 255), WHITE = rgb(1, 1, 1), OFF = rgb(248 / 255, 245 / 255, 238 / 255);
const brDay = (d: Date) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
const plain = (t: string) => t.replace(/<[^>]+>/g, " ").replace(/[*_#>`]+/g, "").replace(/\s+/g, " ").trim();

function addLink(doc: PDFDocument, page: PDFPage, x: number, y: number, w: number, h: number, url: string) {
  const annot = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, y, x + w, y + h], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(url) } });
  const ref = doc.context.register(annot);
  const existing = page.node.lookup(PDFName.of("Annots"));
  if (existing && "push" in (existing as object)) (existing as unknown as { push: (r: unknown) => void }).push(ref);
  else page.node.set(PDFName.of("Annots"), doc.context.obj([ref]));
}

export async function buildLojistaPdf(rows: LojistaPdfRow[], o: LojistaPdfOptions) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${o.title} - ${o.brand}`); doc.setCreator(o.brand); doc.setProducer(o.brand);
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [W, H] = [841.89, 595.28], M = 30, inner = W - 2 * M; // A4 paisagem

  const okCache = new Map<string, boolean>();
  const safe = (t: string, f: PDFFont) => [...t.normalize("NFC").replace(/[\r\n\t\u2028\u2029]+/g, " ").replace(/[\u200b-\u200d\ufeff\u00ad]/g, "").replace(/[−‐‑–—]/g, "-").replace(/[\u00a0\u202f]/g, " ").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/×/g, "x")].map((ch) => {
    if (!okCache.has(ch)) { try { f.encodeText(ch); okCache.set(ch, true); } catch { okCache.set(ch, false); } }
    return okCache.get(ch) ? ch : " ";
  }).join("");
  const wrap = (text: string, f: PDFFont, size: number, width: number, maxLines = 99) => {
    const words = safe(text, f).replace(/\s+/g, " ").trim().split(" ").filter(Boolean); const lines: string[] = []; let cur = "";
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(t, size) <= width) { cur = t; continue; }
      if (cur) lines.push(cur); cur = w;
      while (f.widthOfTextAtSize(cur, size) > width && cur.length > 1) { let i = cur.length; while (i > 1 && f.widthOfTextAtSize(cur.slice(0, i), size) > width) i--; lines.push(cur.slice(0, i)); cur = cur.slice(i); }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { const l = lines.slice(0, maxLines); let last = l[maxLines - 1]; while (last && f.widthOfTextAtSize(`${last}...`, size) > width) last = last.slice(0, -1); l[maxLines - 1] = `${last}...`; return l; }
    return lines;
  };

  const logo = o.logoPng ? await doc.embedPng(o.logoPng).catch(() => null) : null;
  const images = new Map<string, PDFImage | null>();
  const kits = o.kits ?? [];
  await Promise.all([...new Set([...rows.map((r) => r.image), ...kits.flatMap((k) => k.parts.map((p) => p.image))].filter(Boolean) as string[])].map(async (url) => {
    try {
      const bytes = await o.fetchImage(url); if (!bytes) return images.set(url, null);
      const thumb = await sharp(bytes).rotate().resize(300, 300, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
      images.set(url, await doc.embedJpg(thumb));
    } catch { images.set(url, null); }
  }));

  // colunas: foto | produto (nome, código) | descrição | QR code | preço
  const PH = 70, cProd = 200, cQr = 86, cPrice = 104, cDesc = inner - PH - cProd - cQr - cPrice;
  const QR = 50;
  /** QR code desenhado em vetor (nítido em qualquer impressão) + link clicável no PDF. */
  const ipiNote = (pctV: number | undefined, x: number, top: number) => {
    if (!pctV) return;
    const t = safe(`IPI ${pctV.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% incluso`, font), tw = font.widthOfTextAtSize(t, 7);
    page.drawText(t, { x: x + cPrice - 8 - tw, y: top - 34, size: 7, font, color: MUTED });
  };
  const drawQr = (url: string | null, x: number, top: number) => {
    if (!url) { page.drawText("-", { x: x + cQr / 2 - 2, y: top - 20, size: 8, font, color: MUTED }); return; }
    const q = QRCode.create(url, { errorCorrectionLevel: "M" });
    const n = q.modules.size, cell = QR / n, qx = x + (cQr - QR) / 2, qy = top - 6 - QR;
    page.drawRectangle({ x: qx - 3, y: qy - 3, width: QR + 6, height: QR + 6, color: WHITE });
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.modules.get(r, c)) page.drawRectangle({ x: qx + c * cell, y: qy + (n - 1 - r) * cell, width: cell + 0.05, height: cell + 0.05, color: NAVY });
    addLink(doc, page, qx, qy, QR, QR, url);
    ["Mais fotos e", "descrição do produto"].forEach((t, i) => { const tw = font.widthOfTextAtSize(t, 5.6); page.drawText(t, { x: x + (cQr - tw) / 2, y: qy - 9 - i * 6.6, size: 5.6, font, color: MUTED }); });
  };
  const pages: PDFPage[] = [];
  let page!: PDFPage, y = 0;

  const header = (first: boolean, section = "Valor de venda") => {
    page = doc.addPage([W, H]); pages.push(page);
    const bandH = first ? 104 : 46;
    page.drawRectangle({ x: 0, y: H - bandH, width: W, height: bandH, color: NAVY });
    page.drawRectangle({ x: 0, y: H - bandH - 4, width: W, height: 4, color: ORANGE });
    if (logo) { const h = first ? 30 : 18, w = (logo.width / logo.height) * h; page.drawImage(logo, { x: M, y: H - (first ? 22 : 14) - h, width: w, height: h }); }
    else page.drawText(safe(o.brand, bold), { x: M, y: H - 40, size: 20, font: bold, color: WHITE });
    if (first) {
      page.drawText(safe(o.title, bold), { x: M, y: H - 74, size: 15, font: bold, color: WHITE });
      page.drawText(safe(`Atualizada em ${brDay(o.generatedAt)}`, font), { x: M, y: H - 90, size: 8.5, font, color: OFF });
      // contatos à direita
      const c = o.contacts, lines: { t: string; url?: string }[] = [];
      if (c.whatsapp) lines.push({ t: `WhatsApp: ${c.whatsapp}`, url: `https://wa.me/55${c.whatsapp.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "")}` });
      if (c.phone && c.phone !== c.whatsapp) lines.push({ t: `Telefone: ${c.phone}` });
      if (c.email) lines.push({ t: c.email, url: `mailto:${c.email}` });
      lines.push({ t: c.site.replace(/^https?:\/\//, ""), url: c.site });
      if (c.instagram) lines.push({ t: `Instagram: @${c.instagram.replace(/\/$/, "").split("/").pop()}`, url: c.instagram });
      lines.slice(0, 5).forEach((l, i) => {
        const t = safe(l.t, i === lines.length - 1 && l.url === c.site ? bold : font), f = l.url === c.site ? bold : font, size = 9;
        const tw = f.widthOfTextAtSize(t, size), x = W - M - tw, yy = H - 26 - i * 14;
        page.drawText(t, { x, y: yy, size, font: f, color: l.url === c.site ? ORANGE : WHITE });
        if (l.url) addLink(doc, page, x, yy - 2, tw, size + 4, l.url);
      });
    } else {
      const t = safe(o.title, bold); page.drawText(t, { x: W - M - bold.widthOfTextAtSize(t, 10), y: H - 29, size: 10, font: bold, color: WHITE });
    }
    y = H - bandH - 4 - 14;
    // cabeçalho da tabela
    const h = 20; page.drawRectangle({ x: M, y: y - h, width: inner, height: h, color: TINT });
    const th = (t: string, x: number, w: number, right = false) => { const s = safe(t.toUpperCase(), bold), tw = bold.widthOfTextAtSize(s, 7.5); page.drawText(s, { x: right ? x + w - 8 - tw : x + 8, y: y - 13.5, size: 7.5, font: bold, color: NAVY }); };
    th("Foto", M, PH); th(section === "Conjunto" ? "Conjunto" : "Produto", M + PH, cProd); th(section === "Conjunto" ? "Itens e descrição" : "Descrição", M + PH + cProd, cDesc); th("Ver no site", M + PH + cProd + cDesc, cQr); th(section === "Conjunto" ? "Valor do conjunto" : "Valor de venda", M + PH + cProd + cDesc + cQr, cPrice, true);
    y -= h;
  };
  header(true);

  let lastCat: string | undefined;
  rows.forEach((r, idx) => {
    const nameL = wrap(r.variant ? `${r.name} - ${r.variant}` : r.name, bold, 9.5, cProd - 16, 3);
    const descL = wrap(plain(r.description ?? ""), font, 8, cDesc - 16, 6);
    const textH = Math.max(nameL.length * 12 + 16, descL.length * 10.5) + 14;
    const rowH = Math.max(textH, PH + 2, QR + 24);
    const newCat = !!r.category && r.category !== lastCat;
    if (y - rowH - (newCat ? 28 : 0) < M + 28) { header(false); if (r.category) lastCat = undefined; }
    // título da categoria ao mudar de grupo (e no topo de cada página)
    if (r.category && r.category !== lastCat) {
      const cont = !newCat ? " (continuação)" : "";
      page.drawRectangle({ x: M, y: y - 22, width: 3, height: 14, color: ORANGE });
      page.drawText(safe(`${r.category.toUpperCase()}${cont}`, bold), { x: M + 10, y: y - 18, size: 9.5, font: bold, color: NAVY });
      page.drawLine({ start: { x: M, y: y - 26 }, end: { x: M + inner, y: y - 26 }, thickness: 0.8, color: NAVY });
      y -= 28; lastCat = r.category;
    }
    if (idx % 2 === 1) page.drawRectangle({ x: M, y: y - rowH, width: inner, height: rowH, color: rgb(0.985, 0.988, 0.994) });
    page.drawLine({ start: { x: M, y: y - rowH }, end: { x: M + inner, y: y - rowH }, thickness: 0.6, color: LINE });
    const img = r.image ? images.get(r.image) : null, box = PH - 12;
    if (img) { const s = Math.min(box / img.width, box / img.height); const w = img.width * s, h = img.height * s; page.drawImage(img, { x: M + 6 + (box - w) / 2, y: y - 6 - box + (box - h) / 2, width: w, height: h }); }
    else page.drawRectangle({ x: M + 6, y: y - 6 - box, width: box, height: box, borderColor: LINE, borderWidth: 0.6, color: OFF });
    let x = M + PH;
    nameL.forEach((ln, i) => page.drawText(ln, { x: x + 8, y: y - 17 - i * 12, size: 9.5, font: bold, color: NAVY }));
    page.drawText(safe(`Cód. ${r.code}`, font), { x: x + 8, y: y - 17 - nameL.length * 12 - 2, size: 8, font, color: MUTED });
    x += cProd;
    descL.forEach((ln, i) => page.drawText(ln, { x: x + 8, y: y - 16 - i * 10.5, size: 8, font, color: rgb(0.2, 0.24, 0.32) }));
    if (!descL.length) page.drawText("-", { x: x + 8, y: y - 16, size: 8, font, color: MUTED });
    x += cDesc;
    drawQr(r.url, x, y); x += cQr;
    const price = safe(formatBRL(r.priceCents), bold), pw = bold.widthOfTextAtSize(price, 11.5);
    page.drawText(price, { x: x + cPrice - 8 - pw, y: y - 19, size: 11.5, font: bold, color: NAVY });
    page.drawRectangle({ x: x + cPrice - 8 - pw, y: y - 23, width: pw, height: 1.5, color: ORANGE });
    ipiNote(r.ipiPct, x, y);
    y -= rowH;
  });
  if (!rows.length && !kits.length) page.drawText("Nenhum produto com preço de venda para listar.", { x: M, y: y - 24, size: 10, font: bold, color: NAVY });

  // ---- seção Conjuntos ----
  const drawSectionTitle = () => {
    page.drawRectangle({ x: M, y: y - 26, width: 4, height: 18, color: ORANGE });
    page.drawText("Conjuntos", { x: M + 12, y: y - 21, size: 13, font: bold, color: NAVY });
    y -= 32;
    const h = 20; page.drawRectangle({ x: M, y: y - h, width: inner, height: h, color: TINT });
    const th = (t: string, x: number, w: number, right = false) => { const s2 = safe(t.toUpperCase(), bold), tw = bold.widthOfTextAtSize(s2, 7.5); page.drawText(s2, { x: right ? x + w - 8 - tw : x + 8, y: y - 13.5, size: 7.5, font: bold, color: NAVY }); };
    th("Fotos", M, PH); th("Conjunto", M + PH, cProd); th("Itens e descrição", M + PH + cProd, cDesc); th("Ver no site", M + PH + cProd + cDesc, cQr); th("Valor do conjunto", M + PH + cProd + cDesc + cQr, cPrice, true);
    y -= h;
  };
  if (kits.length) {
    if (rows.length) { if (y - 120 < M + 28) header(false, "Conjunto"); else { y -= 18; drawSectionTitle(); } } else drawSectionTitle();
    kits.forEach((k, idx) => {
      const nameL = wrap(k.name, bold, 9.5, cProd - 16, 3);
      const itemL = k.parts.flatMap((p) => wrap(`${p.qty}x ${p.name}`, font, 8, cDesc - 16, 2));
      const descL = k.description ? wrap(plain(k.description), font, 7.5, cDesc - 16, 3) : [];
      const textH = Math.max(nameL.length * 12 + (k.code ? 16 : 4), itemL.length * 10.5 + descL.length * 9.5 + (descL.length ? 4 : 0)) + 14;
      const rowH = Math.max(textH, PH + 2, QR + 24);
      if (y - rowH < M + 28) header(false, "Conjunto");
      if (idx % 2 === 1) page.drawRectangle({ x: M, y: y - rowH, width: inner, height: rowH, color: rgb(0.985, 0.988, 0.994) });
      page.drawLine({ start: { x: M, y: y - rowH }, end: { x: M + inner, y: y - rowH }, thickness: 0.6, color: LINE });
      // até 3 fotos: grade 2x2 dentro da célula
      const cell = (PH - 14) / 2;
      k.parts.slice(0, 3).forEach((p, i) => {
        const cx = M + 5 + (i % 2) * (cell + 4), cy = y - 5 - cell - Math.floor(i / 2) * (cell + 4);
        const img = p.image ? images.get(p.image) : null;
        if (img) { const s2 = Math.min(cell / img.width, cell / img.height); const w = img.width * s2, h = img.height * s2; page.drawImage(img, { x: cx + (cell - w) / 2, y: cy + (cell - h) / 2, width: w, height: h }); }
        else page.drawRectangle({ x: cx, y: cy, width: cell, height: cell, borderColor: LINE, borderWidth: 0.5, color: OFF });
      });
      let x = M + PH;
      nameL.forEach((ln, i) => page.drawText(ln, { x: x + 8, y: y - 17 - i * 12, size: 9.5, font: bold, color: NAVY }));
      if (k.code) page.drawText(safe(`Cód. ${k.code}`, font), { x: x + 8, y: y - 17 - nameL.length * 12 - 2, size: 8, font, color: MUTED });
      x += cProd;
      itemL.forEach((ln, i) => page.drawText(ln, { x: x + 8, y: y - 16 - i * 10.5, size: 8, font, color: rgb(0.2, 0.24, 0.32) }));
      descL.forEach((ln, i) => page.drawText(ln, { x: x + 8, y: y - 16 - itemL.length * 10.5 - 4 - i * 9.5, size: 7.5, font, color: MUTED }));
      x += cDesc;
      drawQr(k.url, x, y); x += cQr;
      const price = safe(formatBRL(k.priceCents), bold), pw = bold.widthOfTextAtSize(price, 11.5);
      page.drawText(price, { x: x + cPrice - 8 - pw, y: y - 19, size: 11.5, font: bold, color: NAVY });
      page.drawRectangle({ x: x + cPrice - 8 - pw, y: y - 23, width: pw, height: 1.5, color: ORANGE });
      ipiNote(k.ipiPct, x, y);
      y -= rowH;
    });
  }
  if (o.note) { if (y - 30 < M + 28) header(false); wrap(o.note, font, 8, inner).forEach((ln, i) => page.drawText(ln, { x: M, y: y - 18 - i * 11, size: 8, font, color: MUTED })); }

  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M - 4 }, end: { x: W - M, y: M - 4 }, thickness: 0.6, color: LINE });
    const left = safe([o.brand, o.contacts.whatsapp ?? o.contacts.phone, o.contacts.site.replace(/^https?:\/\//, "")].filter(Boolean).join("  |  "), font);
    p.drawText(left, { x: M, y: M - 16, size: 7.5, font, color: MUTED });
    const site = o.contacts.site.replace(/^https?:\/\//, ""), lw = font.widthOfTextAtSize(left, 7.5), sw = font.widthOfTextAtSize(site, 7.5);
    addLink(doc, p, M + lw - sw, M - 18, sw, 10, o.contacts.site);
    const t = `Página ${i + 1} de ${pages.length}`;
    p.drawText(safe(t, font), { x: W - M - font.widthOfTextAtSize(t, 7.5), y: M - 16, size: 7.5, font, color: MUTED });
  });
  return doc.save();
}
