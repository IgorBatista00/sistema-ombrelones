import "server-only";
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import sharp from "sharp";
import QRCode from "qrcode";
import { formatBRL } from "@/lib/money";

/**
 * Catálogo de produtos em PDF (A4 retrato) com a identidade da Ombrelar: capa azul-marinho com o logo,
 * uma seção por categoria, dois produtos por página (foto grande, descrição, QR code da página no site)
 * e contracapa com os contatos. Preço só quando vem de uma tabela de venda.
 */
export type CatalogItem = {
  category: string; name: string; code: string; description: string | null; image: string | null;
  url: string | null; noBase: boolean;
  /** opções (medida/cor); label null = produto sem variação. Preço null = sem preço no catálogo. */
  options: { label: string | null; priceCents: number | null }[];
};
export type CatalogOptions = {
  brand: string; title: string; edition: string; priceNote: string | null; generatedAt: Date;
  logoNegPng: Uint8Array | null; symbolPng?: Uint8Array | null; fontRegular: Uint8Array | null; fontBold: Uint8Array | null;
  seller: { name: string; phone: string | null } | null;
  contacts: { phone: string | null; whatsapp: string | null; email: string | null; instagram: string | null; site: string; address: string | null };
  fetchImage: (url: string) => Promise<Uint8Array | null>;
};

const NAVY = rgb(17 / 255, 39 / 255, 80 / 255), ORANGE = rgb(1, 107 / 255, 43 / 255), MUTED = rgb(83 / 255, 108 / 255, 153 / 255);
const LINE = rgb(226 / 255, 230 / 255, 237 / 255), WHITE = rgb(1, 1, 1), OFF = rgb(248 / 255, 245 / 255, 238 / 255), PALE = rgb(200 / 255, 211 / 255, 230 / 255);
const W = 595.28, H = 841.89, M = 40;

function addLink(doc: PDFDocument, page: PDFPage, x: number, y: number, w: number, h: number, url: string) {
  const ref = doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, y, x + w, y + h], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(url) } }));
  const existing = page.node.lookup(PDFName.of("Annots"));
  if (existing && "push" in (existing as object)) (existing as unknown as { push: (r: unknown) => void }).push(ref);
  else page.node.set(PDFName.of("Annots"), doc.context.obj([ref]));
}

export async function buildCatalogPdf(items: CatalogItem[], o: CatalogOptions) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`${o.title} - ${o.brand}`); doc.setAuthor(o.brand); doc.setCreator(o.brand); doc.setProducer(o.brand);
  // Mona Sans (fonte da marca); sem ela, Helvetica
  const font: PDFFont = o.fontRegular ? await doc.embedFont(o.fontRegular, { subset: true }).catch(() => doc.embedFont(StandardFonts.Helvetica)) : await doc.embedFont(StandardFonts.Helvetica);
  const bold: PDFFont = o.fontBold ? await doc.embedFont(o.fontBold, { subset: true }).catch(() => doc.embedFont(StandardFonts.HelveticaBold)) : await doc.embedFont(StandardFonts.HelveticaBold);

  const okCache = new Map<string, boolean>();
  const safe = (t: string, f: PDFFont) => [...t.normalize("NFC").replace(/[\r\n\t\u2028\u2029]+/g, " ").replace(/[\u200b-\u200d\ufeff\u00ad]/g, "").replace(/[\u00a0\u202f]/g, " ")].map((ch) => {
    const k = `${f === bold ? "b" : "r"}${ch}`;
    if (!okCache.has(k)) { try { f.encodeText(ch); okCache.set(k, true); } catch { okCache.set(k, false); } }
    return okCache.get(k) ? ch : " ";
  }).join("");
  const wrap = (text: string, f: PDFFont, size: number, width: number) => {
    const words = safe(text, f).replace(/\s+/g, " ").trim().split(" ").filter(Boolean); const lines: string[] = []; let cur = "";
    for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (f.widthOfTextAtSize(t, size) <= width) { cur = t; continue; } if (cur) lines.push(cur); cur = w; }
    if (cur) lines.push(cur);
    return lines;
  };
  const text = (p: PDFPage, t: string, x: number, y: number, size: number, f: PDFFont, color = NAVY) => p.drawText(safe(t, f), { x, y, size, font: f, color });
  const textRight = (p: PDFPage, t: string, xr: number, y: number, size: number, f: PDFFont, color = NAVY) => { const s = safe(t, f); p.drawText(s, { x: xr - f.widthOfTextAtSize(s, size), y, size, font: f, color }); };
  const textCenter = (p: PDFPage, t: string, y: number, size: number, f: PDFFont, color = NAVY) => { const s = safe(t, f); p.drawText(s, { x: (W - f.widthOfTextAtSize(s, size)) / 2, y, size, font: f, color }); };

  const logoNeg = o.logoNegPng ? await doc.embedPng(o.logoNegPng).catch(() => null) : null;
  const symbol = o.symbolPng ? await doc.embedPng(o.symbolPng).catch(() => null) : null;
  const images = new Map<string, PDFImage | null>();
  await Promise.all([...new Set(items.map((i) => i.image).filter(Boolean) as string[])].map(async (url) => {
    try {
      const bytes = await o.fetchImage(url); if (!bytes) return images.set(url, null);
      const jpg = await sharp(bytes).rotate().resize(900, 900, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 84 }).toBuffer();
      images.set(url, await doc.embedJpg(jpg));
    } catch { images.set(url, null); }
  }));
  const contactLines = [
    o.contacts.whatsapp && `WhatsApp ${o.contacts.whatsapp}`, o.contacts.phone && o.contacts.phone !== o.contacts.whatsapp && `Telefone ${o.contacts.phone}`,
    o.contacts.email, o.contacts.instagram && `Instagram @${o.contacts.instagram.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, "")}`,
  ].filter(Boolean) as string[];
  const siteShort = o.contacts.site.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const dateBR = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(o.generatedAt);

  // ---------------------------------------------------------------- capa
  {
    const p = doc.addPage([W, H]);
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: NAVY });
    p.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: ORANGE });
    if (logoNeg) { const h = 58, w = logoNeg.width * (h / logoNeg.height); p.drawImage(logoNeg, { x: M, y: H - 120, width: w, height: h }); }
    else text(p, o.brand, M, H - 100, 34, bold, WHITE);
    text(p, "SOLUÇÕES EM SOMBREAMENTO", M, H - 150, 10, bold, ORANGE);
    const titleLines = wrap(o.title, bold, 40, W - 2 * M).slice(0, 3);
    titleLines.forEach((l, i) => text(p, l, M, H - 220 - i * 46, 40, bold, WHITE));
    let y = H - 220 - titleLines.length * 46 - 6;
    text(p, o.edition, M, y, 13, font, PALE); y -= 22;
    wrap("Empresa especializada em soluções para sombreamento. Somos importadores de ombrelones, guarda-sóis, bases e acessórios.", font, 12, W - 2 * M - 60).forEach((l) => { text(p, l, M, y, 12, font, WHITE); y -= 17; });
    // foto de destaque: o primeiro produto com foto
    const hero = items.map((i) => i.image && images.get(i.image)).find(Boolean) as PDFImage | undefined;
    if (hero) {
      const boxW = W - 2 * M, boxH = 330, boxY = 150;
      p.drawRectangle({ x: M, y: boxY, width: boxW, height: boxH, color: WHITE });
      const s = Math.min((boxW - 24) / hero.width, (boxH - 24) / hero.height);
      p.drawImage(hero, { x: M + (boxW - hero.width * s) / 2, y: boxY + (boxH - hero.height * s) / 2, width: hero.width * s, height: hero.height * s });
    } else if (symbol) {
      // sem foto: o símbolo (sol) grande e discreto
      const w = 420, h = symbol.height * (w / symbol.width);
      p.drawImage(symbol, { x: W - w + 90, y: 150, width: w, height: h, opacity: 0.12 });
    }
    if (o.seller) { text(p, "Seu consultor", M, 112, 9, bold, ORANGE); text(p, [o.seller.name, o.seller.phone].filter(Boolean).join(" · "), M, 96, 12, bold, WHITE); }
    text(p, siteShort, M, 56, 12, bold, WHITE);
    if (contactLines[0]) textRight(p, contactLines[0], W - M, 56, 12, font, WHITE);
    addLink(doc, p, M, 50, bold.widthOfTextAtSize(safe(siteShort, bold), 12), 16, o.contacts.site);
  }

  // ---------------------------------------------------------------- páginas de produto
  const footer = (p: PDFPage, n: number) => {
    p.drawLine({ start: { x: M, y: 34 }, end: { x: W - M, y: 34 }, thickness: 0.6, color: LINE });
    text(p, `${o.brand} · ${siteShort}`, M, 20, 8.5, font, MUTED);
    textRight(p, String(n), W - M, 20, 8.5, bold, NAVY);
  };
  let pageNo = 1;
  const header = (p: PDFPage, category: string) => {
    p.drawRectangle({ x: 0, y: H - 70, width: W, height: 70, color: NAVY });
    p.drawRectangle({ x: 0, y: H - 74, width: W, height: 4, color: ORANGE });
    text(p, category.toUpperCase(), M, H - 44, 15, bold, WHITE);
    if (logoNeg) { const h = 22, w = logoNeg.width * (h / logoNeg.height); p.drawImage(logoNeg, { x: W - M - w, y: H - 47, width: w, height: h }); }
  };
  const SLOT_TOP = H - 96, SLOT_H = (SLOT_TOP - 50) / 2;
  const drawItem = (p: PDFPage, it: CatalogItem, top: number) => {
    const bottom = top - SLOT_H + 14, imgW = 228, imgH = SLOT_H - 30;
    p.drawRectangle({ x: M, y: bottom, width: imgW, height: imgH, color: OFF });
    const img = it.image ? images.get(it.image) : null;
    if (img) { const s = Math.min((imgW - 16) / img.width, (imgH - 16) / img.height); p.drawImage(img, { x: M + (imgW - img.width * s) / 2, y: bottom + (imgH - img.height * s) / 2, width: img.width * s, height: img.height * s }); }
    const x = M + imgW + 22, cw = W - M - x;
    let y = top - 26;
    const nameLines = wrap(it.name, bold, 17, cw).slice(0, 3);
    nameLines.forEach((l) => { text(p, l, x, y, 17, bold); y -= 21; });
    text(p, `Código ${it.code}`, x, y + 4, 9, font, MUTED); y -= 18;
    if (it.noBase) {
      const t = safe("Base não inclusa · vendida separadamente", bold), tw = bold.widthOfTextAtSize(t, 8.5);
      p.drawRectangle({ x, y: y - 4, width: tw + 14, height: 16, color: rgb(1, 237 / 255, 226 / 255), borderColor: ORANGE, borderWidth: 0.8 });
      p.drawText(t, { x: x + 7, y: y + 0.5, size: 8.5, font: bold, color: NAVY }); y -= 24;
    }
    // descrição: linhas do cadastro (os "•" viram itens), até caber no espaço acima do preço
    const limit = bottom + (it.options.length === 1 && it.options[0].label == null ? 78 : 30 + Math.min(it.options.length, 6) * 14 + (it.options.length > 6 ? 14 : 0));
    const paras = (it.description ?? "").split(/\n+/).map((s) => s.replace(/^[•\-*·]\s*/, "").trim()).filter(Boolean);
    outer: for (const [i, para] of paras.entries()) {
      const bullet = i > 0 || /^[•\-*·]/.test((it.description ?? "").split(/\n+/).filter(Boolean)[0] ?? "");
      for (const [j, l] of wrap(para, font, 9.5, cw - (bullet ? 10 : 0)).entries()) {
        if (y < limit) { text(p, "...", x, y + 10, 9.5, font, MUTED); break outer; }
        if (bullet && j === 0) p.drawCircle({ x: x + 2.5, y: y + 3, size: 1.6, color: ORANGE });
        text(p, l, x + (bullet ? 10 : 0), y, 9.5, font, MUTED); y -= 13;
      }
      y -= 3;
    }
    // rodapé do item: preço (ou convite) + QR code da página no site
    const qr = 52, qy = bottom;
    if (it.url) {
      const q = QRCode.create(it.url, { errorCorrectionLevel: "M" }), n = q.modules.size, cell = qr / n, qx = W - M - qr;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.modules.get(r, c)) p.drawRectangle({ x: qx + c * cell, y: qy + (n - 1 - r) * cell, width: cell + 0.05, height: cell + 0.05, color: NAVY });
      textRight(p, "Veja no site", W - M, qy + qr + 5, 7.5, font, MUTED);
      addLink(doc, p, qx, qy, qr, qr, it.url);
    }
    const priced = it.options.filter((op) => op.priceCents != null);
    const single = it.options.length === 1 && it.options[0].label == null;
    if (single && priced.length) {
      text(p, formatBRL(priced[0].priceCents!), x, qy + 22, 20, bold, NAVY);
      text(p, o.priceNote ?? "", x, qy + 8, 8, font, MUTED);
    } else if (!single) {
      // até 6 opções na lista; o resto fica como "+ N opções"
      const ops = it.options.slice(0, 6), rowH = 14, listW = cw - (it.url ? qr + 14 : 0);
      let ly = qy + (ops.length - 1) * rowH + (it.options.length > 6 ? rowH : 0);
      text(p, priced.length ? `Opções · ${o.priceNote ?? ""}` : "Opções disponíveis", x, ly + rowH + 2, 8, bold, ORANGE);
      for (const op of ops) {
        text(p, wrap(op.label ?? "", font, 9.5, listW - 80)[0] ?? "", x, ly, 9.5, font, NAVY);
        if (op.priceCents != null) textRight(p, formatBRL(op.priceCents), x + listW, ly, 9.5, bold, NAVY);
        p.drawLine({ start: { x, y: ly - 4 }, end: { x: x + listW, y: ly - 4 }, thickness: 0.4, color: LINE });
        ly -= rowH;
      }
      if (it.options.length > 6) text(p, `+ ${it.options.length - 6} opções no site`, x, ly, 8.5, font, MUTED);
    }
    if (!priced.length && single) {
      text(p, "Consulte condições", x, qy + 24, 12, bold, ORANGE);
      text(p, "com o nosso comercial", x, qy + 10, 9, font, MUTED);
    }
  };
  const groups: [string, CatalogItem[]][] = [];
  for (const it of items) { const g = groups.at(-1); if (g && g[0] === it.category) g[1].push(it); else groups.push([it.category, [it]]); }
  for (const [cat, list] of groups) {
    for (let i = 0; i < list.length; i += 2) {
      const p = doc.addPage([W, H]); pageNo++;
      header(p, cat);
      drawItem(p, list[i], SLOT_TOP);
      if (list[i + 1]) { p.drawLine({ start: { x: M, y: SLOT_TOP - SLOT_H }, end: { x: W - M, y: SLOT_TOP - SLOT_H }, thickness: 0.6, color: LINE }); drawItem(p, list[i + 1], SLOT_TOP - SLOT_H); }
      footer(p, pageNo);
    }
  }

  // ---------------------------------------------------------------- contracapa
  {
    const p = doc.addPage([W, H]);
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: NAVY });
    p.drawRectangle({ x: 0, y: 0, width: W, height: 10, color: ORANGE });
    if (logoNeg) { const h = 64, w = logoNeg.width * (h / logoNeg.height); p.drawImage(logoNeg, { x: (W - w) / 2, y: H - 260, width: w, height: h }); }
    textCenter(p, "Fale com a gente", H - 330, 22, bold, WHITE);
    let y = H - 370;
    if (o.seller) { textCenter(p, "Seu consultor", y, 10, bold, ORANGE); y -= 20; textCenter(p, [o.seller.name, o.seller.phone].filter(Boolean).join(" · "), y, 14, bold, WHITE); y -= 36; }
    for (const l of contactLines) { textCenter(p, l, y, 13, font, WHITE); y -= 22; }
    textCenter(p, siteShort, y - 6, 15, bold, ORANGE); y -= 40;
    if (o.contacts.address) for (const l of wrap(o.contacts.address, font, 10, W - 2 * M - 80)) { textCenter(p, l, y, 10, font, PALE); y -= 14; }
    const note = o.priceNote
      ? `Valores ${o.priceNote}, válidos na data de emissão (${dateBR}) e sujeitos a alteração sem aviso. Frete e condições de pagamento a combinar.`
      : `Catálogo emitido em ${dateBR}. Preços e condições com o nosso comercial. Imagens ilustrativas.`;
    wrap(note, font, 9, W - 2 * M - 60).forEach((l, i) => textCenter(p, l, 90 - i * 13, 9, font, PALE));
  }
  return doc.save();
}
