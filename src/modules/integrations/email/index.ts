/**
 * E-mails transacionais. Os templates ficam aqui; o envio depende de
 * EMAIL_PROVIDER. Sem provedor configurado, em desenvolvimento o conteúdo
 * é registrado no console; em produção, a falha é registrada como pendência
 * (o fluxo de negócio NÃO é interrompido nem simula envio).
 */
export type EmailTemplate =
  | { kind: "verify-email"; name: string; url: string }
  | { kind: "password-reset"; name: string; url: string }
  | { kind: "order-created"; orderNumber: string; url: string }
  | { kind: "payment-confirmed"; orderNumber: string; url: string }
  | { kind: "quote-available"; orderNumber: string; url: string }
  | { kind: "quote-requested-admin"; orderNumber: string; company: string; url: string }
  | { kind: "order-shipped"; orderNumber: string; url: string; tracking?: string | null }
  | { kind: "order-delivered"; orderNumber: string; url: string }
  | { kind: "billing-docs"; subject: string; text: string };

const brand = "Ombrelar";

export function render(t: EmailTemplate): { subject: string; text: string } {
  switch (t.kind) {
    case "verify-email":
      return { subject: `Confirme seu e-mail — ${brand}`, text: `Olá, ${t.name}.\n\nConfirme seu e-mail para liberar as compras:\n${t.url}\n\nO link expira em 48 horas.` };
    case "password-reset":
      return { subject: `Redefinição de senha — ${brand}`, text: `Olá, ${t.name}.\n\nPara criar uma nova senha, acesse:\n${t.url}\n\nO link expira em 1 hora. Se não foi você, ignore esta mensagem.` };
    case "order-created":
      return { subject: `Pedido nº ${t.orderNumber} registrado`, text: `Recebemos seu pedido nº ${t.orderNumber}.\nAcompanhe em: ${t.url}` };
    case "payment-confirmed":
      return { subject: `Pagamento confirmado — pedido nº ${t.orderNumber}`, text: `O pagamento do pedido nº ${t.orderNumber} foi confirmado pelo provedor.\n${t.url}` };
    case "quote-available":
      return { subject: `Cotação de frete disponível — pedido nº ${t.orderNumber}`, text: `A cotação de frete do seu pedido está disponível para aceite.\n${t.url}` };
    case "quote-requested-admin":
      return { subject: `Nova solicitação de cotação — pedido nº ${t.orderNumber}`, text: `${t.company} solicitou cotação de frete.\n${t.url}` };
    case "order-shipped":
      return { subject: `Pedido nº ${t.orderNumber} expedido`, text: `Seu pedido foi expedido.${t.tracking ? `\nRastreamento: ${t.tracking}` : ""}\n${t.url}` };
    case "billing-docs":
      return { subject: t.subject, text: t.text };
    case "order-delivered":
      return { subject: `Pedido nº ${t.orderNumber} entregue`, text: `A entrega do pedido nº ${t.orderNumber} foi confirmada.\n${t.url}` };
  }
}

export type EmailAttachment = { filename: string; content: Buffer };

export async function sendEmail(to: string, template: EmailTemplate, attachments: EmailAttachment[] = []) {
  const { subject, text } = render(template);
  const provider = process.env.EMAIL_PROVIDER;
  if (!provider) {
    if (process.env.APP_ENV !== "production") {
      console.info(`[email:dev] para=${to} assunto="${subject}"\n${text}`);
      return { sent: false, reason: "dev-console" as const };
    }
    console.error(`[email] PENDENTE: EMAIL_PROVIDER não configurado. E-mail "${subject}" não enviado.`);
    return { sent: false, reason: "not-configured" as const };
  }
  if (provider === "resend") return sendViaResend(to, subject, text, attachments);
  console.error(`[email] Provedor "${provider}" não suportado (use "resend").`);
  return { sent: false, reason: "not-implemented" as const };
}

/** O envio está pronto para uso? (aparece em Configurações → Integrações) */
export const isEmailConfigured = () => process.env.EMAIL_PROVIDER === "resend" && !!process.env.RESEND_API_KEY?.trim() && !!process.env.EMAIL_FROM?.trim();

/** Resend (resend.com): plano gratuito de 3.000 e-mails/mês (100/dia). Remetente precisa ser de um domínio verificado lá. */
async function sendViaResend(to: string, subject: string, text: string, attachments: EmailAttachment[] = []) {
  const key = process.env.RESEND_API_KEY?.trim(), from = process.env.EMAIL_FROM?.trim();
  if (!key || !from) {
    console.error("[email] PENDENTE: RESEND_API_KEY ou EMAIL_FROM não configurados.");
    return { sent: false, reason: "not-configured" as const };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, text, ...(attachments.length ? { attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })) } : {}), ...(process.env.EMAIL_REPLY_TO?.trim() ? { reply_to: process.env.EMAIL_REPLY_TO.trim() } : {}) }),
      signal: AbortSignal.timeout(attachments.length ? 30_000 : 10_000),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { name?: string; message?: string };
      console.error(`[email] Resend recusou (${res.status}) ${body.name ?? ""}: ${body.message?.slice(0, 200) ?? ""}`); // sem destinatário nem conteúdo no log
      return { sent: false, reason: "provider-error" as const };
    }
    return { sent: true as const };
  } catch {
    console.error("[email] Resend indisponível (falha de rede/tempo).");
    return { sent: false, reason: "provider-error" as const };
  }
}
