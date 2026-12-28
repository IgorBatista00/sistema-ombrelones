import { describe, expect, it } from "vitest";
import { dispatchMessages, readyToSend, validEmail, waNumber } from "@/modules/finance/dispatch-rules";

describe("envio de NF e boletos", () => {
  it("número do WhatsApp", () => {
    expect(waNumber("(37) 99999-0000")).toBe("5537999990000");
    expect(waNumber("+55 37 3381-0000")).toBe("553733810000");
    expect(waNumber("99999-0000")).toBeNull();
    expect(waNumber(null)).toBeNull();
  });
  it("e-mail", () => {
    expect(validEmail(" Loja@Exemplo.com.br ")).toBe("loja@exemplo.com.br");
    expect(validEmail("a@b")).toBeNull();
    expect(validEmail("a@b.com; c@d.com")).toBeNull();
  });
  it("pronta para enviar", () => {
    expect(readyToSend({ invoiceNumber: null, parcels: [] })).toBe(false);
    expect(readyToSend({ invoiceNumber: "12", parcels: [{ status: "ABERTO", stage: "boleto_emitido" }, { status: "RECEBIDO", stage: "recebido" }] })).toBe(true);
    expect(readyToSend({ invoiceNumber: "12", parcels: [{ status: "ABERTO", stage: "boleto_a_emitir" }] })).toBe(false);
    expect(readyToSend({ invoiceNumber: "12", parcels: [{ status: "ABERTO", stage: "forma_a_definir" }] })).toBe(false);
    expect(readyToSend({ invoiceNumber: "12", parcels: [{ status: "ABERTO", stage: "aguardando" }] })).toBe(true);
  });
  it("mensagens", () => {
    const m = dispatchMessages({ brand: "Ombrelar", client: "Loja Sol Ltda", code: "NOV-1", invoiceNumber: "123", boletos: [{ label: "1/2", dueDate: new Date("2027-01-10T15:00:00Z"), amountCents: 50000, line: "2379..." }], link: "https://x/documentos/t", attached: true, contact: "(37) 9999" });
    expect(m.subject).toBe("NF 123 e boleto(s) · pedido NOV-1 · Ombrelar");
    expect(m.text).toContain("Seguem em anexo a nota fiscal nº 123");
    expect(m.text).toContain("Linha digitável: 2379...");
    expect(m.whatsapp).toContain("https://x/documentos/t");
    expect(m.whatsapp).toContain("1/2: vence 10/01/2027");
  });
});
