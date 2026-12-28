/** Envio da NF e dos boletos ao cliente — regras puras. */

/** Celular brasileiro para o link do WhatsApp: só dígitos com 55 na frente. Inválido → null. */
export function waNumber(raw: string | null | undefined): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (!/^55\d{10,11}$/.test(d)) return null;
  return d;
}

export const validEmail = (e: string | null | undefined) => {
  const t = String(e ?? "").trim();
  return /^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(t) ? t.toLowerCase() : null;
};

/** Pronta para enviar: tem NF e nenhuma parcela em aberto está sem boleto (ou com a forma de pagamento a definir). */
export function readyToSend(s: { invoiceNumber: string | null; parcels: { status: string; stage: string }[] }) {
  if (!s.invoiceNumber) return false;
  return !s.parcels.some((p) => p.status === "ABERTO" && (p.stage === "boleto_a_emitir" || p.stage === "forma_a_definir"));
}

export type DispatchBoleto = { label: string; dueDate: Date | null; amountCents: number; line: string | null };

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const day = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "a definir");

/** Textos do e-mail e do WhatsApp. */
export function dispatchMessages(o: { brand: string; client: string; code: string; invoiceNumber: string; boletos: DispatchBoleto[]; link: string; attached: boolean; contact: string | null }) {
  const first = o.client.split(/\s+/)[0] ?? o.client;
  const bl = o.boletos.map((b) => `• ${b.label} · vence ${day(b.dueDate)} · ${brl(b.amountCents)}${b.line ? `\n  Linha digitável: ${b.line}` : ""}`).join("\n");
  const subject = `NF ${o.invoiceNumber}${o.boletos.length ? " e boleto(s)" : ""} · pedido ${o.code} · ${o.brand}`;
  const text = [
    `Olá, ${first}!`, "",
    `Segue${o.attached ? "m em anexo" : "m"} a nota fiscal nº ${o.invoiceNumber}${o.boletos.length ? " e o(s) boleto(s)" : ""} do seu pedido ${o.code}.`,
    ...(o.boletos.length ? ["", "Boletos:", bl] : []),
    "", `Você também pode ver e baixar os documentos neste link: ${o.link}`,
    "", "Qualquer dúvida, é só responder este e-mail" + (o.contact ? ` ou chamar no WhatsApp ${o.contact}.` : "."), "", `Obrigado!\n${o.brand}`,
  ].join("\n");
  const whatsapp = [
    `Olá, ${first}! Aqui é da ${o.brand}.`,
    `Segue a nota fiscal nº ${o.invoiceNumber}${o.boletos.length ? " e o(s) boleto(s)" : ""} do seu pedido ${o.code}:`,
    o.link,
    ...(o.boletos.length ? ["", ...o.boletos.map((b) => `${b.label}: vence ${day(b.dueDate)} · ${brl(b.amountCents)}`)] : []),
    "", "Qualquer dúvida, estou à disposição.",
  ].join("\n");
  return { subject, text, whatsapp };
}
