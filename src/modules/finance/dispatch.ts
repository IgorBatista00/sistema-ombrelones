import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { randomToken, sha256 } from "@/lib/crypto";
import { appUrl } from "@/lib/app-url";
import { getSiteSettings } from "@/modules/companies/site-settings";
import { formatPhone } from "@/modules/clients/rules";
import { isEmailConfigured, sendEmail, type EmailAttachment } from "@/modules/integrations/email";
import { openDocument } from "@/modules/integrations/storage/private";
import { parcelStage } from "./billing-rules";
import { dispatchMessages, readyToSend, validEmail, waNumber } from "./dispatch-rules";

/**
 * Financeiro › Prontos para enviar: vendas com NF e boletos prontos. "Enviar para cliente" manda e-mail (com os arquivos
 * anexados) e abre o WhatsApp com a mensagem pronta e o link dos documentos. O link público vale 60 dias.
 */
const LINK_DAYS = 60;
const MAX_ATTACH = 25 * 1024 * 1024; // acima disso vai só o link

const snap = (j: unknown) => (j && typeof j === "object" ? (j as Record<string, string>) : {});

async function salesWithDocs(where: Prisma.SaleWhereInput) {
  const sales = await db.sale.findMany({
    where: { status: "ATIVA", quoteId: { not: null }, invoiceNumber: { not: null }, ...where }, orderBy: { invoicedAt: "desc" }, take: 1000,
    include: {
      receivables: { orderBy: { position: "asc" }, include: { documents: { where: { deletedAt: null, type: "BOLETO" }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true, storageKey: true } } } },
      documents: { where: { deletedAt: null, type: "NOTA_FISCAL" }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true, storageKey: true } },
      dispatches: { orderBy: { sentAt: "desc" }, take: 1, select: { sentAt: true, sentBy: true, email: true, emailStatus: true, whatsapp: true } },
      quote: { select: { clientSnapshot: true, client: { select: { email: true, mobile: true, phone: true } } } },
    },
  });
  return sales.map((s) => {
    const c = snap(s.quote?.clientSnapshot);
    const parcels = s.receivables.map((r) => ({ ...r, stage: parcelStage({ ...r, hasBoletoDoc: r.documents.length > 0 }, s.paymentTerms) }));
    const boletos = parcels.filter((p) => p.status === "ABERTO" && p.stage === "boleto_emitido");
    return {
      sale: s, parcels, boletos,
      email: validEmail(s.quote?.client?.email) ?? validEmail(c.email),
      whatsapp: waNumber(s.quote?.client?.mobile) ?? waNumber(c.mobile) ?? waNumber(s.quote?.client?.phone),
      ready: readyToSend({ invoiceNumber: s.invoiceNumber, parcels }),
    };
  });
}

export async function readyToSendView(f: { q?: string; pedido?: string; enviados?: boolean }) {
  const t = f.q?.trim();
  const rows = (await salesWithDocs({
    ...(f.pedido ? { category: f.pedido === "sem" ? null : f.pedido } : {}),
    ...(t ? { OR: [{ code: { contains: t, mode: "insensitive" } }, { clientName: { contains: t, mode: "insensitive" } }, { invoiceNumber: { contains: t.replace(/\D/g, "") || t } }] } : {}),
  })).filter((r) => r.ready);
  const pending = rows.filter((r) => !r.sale.dispatches.length), sent = rows.filter((r) => r.sale.dispatches.length);
  const list = (f.enviados ? sent : pending).map((r) => ({
    id: r.sale.id, code: r.sale.code, clientName: r.sale.clientName, category: r.sale.category, totalCents: r.sale.totalCents, invoiceNumber: r.sale.invoiceNumber!, invoiceDate: r.sale.invoiceDate,
    nfDocs: r.sale.documents.map((d) => ({ id: d.id, fileName: d.fileName })),
    boletos: r.boletos.map((b) => ({ id: b.id, label: b.label, dueDate: b.dueDate, amountCents: b.amountCents, line: b.boletoNumber, docs: b.documents.map((d) => ({ id: d.id, fileName: d.fileName })) })),
    otherParcels: r.parcels.filter((p) => p.status === "ABERTO" && p.stage === "aguardando").length,
    email: r.email, whatsapp: r.whatsapp ? formatPhone(r.whatsapp.slice(2)) : null, last: r.sale.dispatches[0] ?? null,
  }));
  return { list, pendingCount: pending.length, pendingCents: pending.reduce((a, r) => a + r.sale.totalCents, 0), sentCount: sent.length };
}

async function toBuffer(body: ReadableStream<Uint8Array> | Buffer) {
  if (body instanceof Buffer) return body;
  return Buffer.from(await new Response(body as ReadableStream<Uint8Array>).arrayBuffer());
}

/** Envia a NF e os boletos: e-mail (com anexos) e a mensagem do WhatsApp (o link abre na tela de quem enviou). */
export async function sendSaleDocs(actor: { id: string; name: string }, saleId: string) {
  const [r] = await salesWithDocs({ id: saleId });
  if (!r) throw new AppError("NOT_FOUND", "Venda não encontrada ou sem NF.", 404);
  if (!r.ready) throw new AppError("VALIDATION", "Ainda falta boleto (ou a forma de pagamento) de alguma parcela.", 422);
  if (!r.email && !r.whatsapp) throw new AppError("VALIDATION", "O cliente não tem e-mail nem celular válidos no cadastro. Complete o cadastro do cliente (ou o orçamento) e tente de novo.", 422);
  const s = r.sale;
  const docs = [...s.documents, ...r.boletos.flatMap((b) => b.documents)];
  const token = randomToken(24);
  const link = `${appUrl().replace(/\/$/, "")}/documentos/${token}`;
  const site = await getSiteSettings();
  const contact = site.whatsapp ? formatPhone(site.whatsapp) : site.phone ? formatPhone(site.phone) : null;

  // anexos: até 25 MB no total (acima disso o e-mail leva só o link)
  const totalSize = docs.reduce((a, d) => a + d.sizeBytes, 0);
  let attachments: EmailAttachment[] = [];
  if (r.email && totalSize <= MAX_ATTACH) {
    try { attachments = await Promise.all(docs.map(async (d) => ({ filename: d.fileName, content: await toBuffer(await openDocument(d.storageKey)) }))); } catch { attachments = []; }
  }
  const msg = dispatchMessages({
    brand: site.brandName, client: s.clientName, code: s.code, invoiceNumber: s.invoiceNumber!, link, contact,
    boletos: r.boletos.map((b) => ({ label: b.label, dueDate: b.dueDate, amountCents: b.amountCents, line: b.boletoNumber })), attached: attachments.length > 0,
  });
  let emailStatus = "sem_email";
  if (r.email) {
    if (!isEmailConfigured() && process.env.APP_ENV === "production") emailStatus = "nao_configurado";
    else { const res = await sendEmail(r.email, { kind: "billing-docs", subject: msg.subject, text: msg.text }, attachments); emailStatus = res.sent ? "enviado" : res.reason === "not-configured" ? "nao_configurado" : res.reason === "dev-console" ? "enviado" : "falhou"; }
  }
  if (emailStatus !== "enviado" && !r.whatsapp) throw new AppError("EMAIL", emailStatus === "nao_configurado" ? "O envio de e-mail não está configurado (Configurações › Integrações) e o cliente não tem celular para o WhatsApp." : "Não foi possível enviar o e-mail e o cliente não tem celular para o WhatsApp. Tente de novo em instantes.", 502);
  await db.$transaction([
    db.saleDispatch.create({ data: { saleId: s.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + LINK_DAYS * 86_400_000), sentById: actor.id, sentBy: actor.name, email: r.email, emailStatus, whatsapp: r.whatsapp, docIds: docs.map((d) => d.id) } }),
    db.auditLog.create({ data: { actorId: actor.id, action: "sale.docs_sent", entity: "Sale", entityId: s.id, after: { emailStatus, whatsapp: !!r.whatsapp, docs: docs.length } } }),
  ]);
  return {
    emailStatus, email: r.email,
    whatsappUrl: r.whatsapp ? `https://wa.me/${r.whatsapp}?text=${encodeURIComponent(msg.whatsapp)}` : null,
  };
}

/** Página pública do link: só os documentos daquele envio, enquanto o link vale. */
export async function publicDispatch(token: string) {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const d = await db.saleDispatch.findUnique({ where: { tokenHash: sha256(token) }, include: { sale: { select: { code: true, clientName: true, invoiceNumber: true, status: true, receivables: { where: { status: "ABERTO" }, orderBy: { position: "asc" }, select: { label: true, dueDate: true, amountCents: true, boletoNumber: true, documents: { where: { deletedAt: null, type: "BOLETO" }, select: { id: true } } } } } } } });
  if (!d || d.expiresAt < new Date() || d.sale.status !== "ATIVA") return null;
  const docs = await db.financeDocument.findMany({ where: { id: { in: d.docIds }, deletedAt: null }, select: { id: true, type: true, fileName: true, mimeType: true, storageKey: true } });
  return { dispatch: d, docs };
}
