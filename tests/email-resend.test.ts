import { afterEach, describe, expect, it, vi } from "vitest";
import { sendEmail, isEmailConfigured } from "@/modules/integrations/email";

const env = { ...process.env };
afterEach(() => { process.env = { ...env }; vi.restoreAllMocks(); });

describe("e-mail pelo Resend", () => {
  it("envia com remetente, assunto e texto do modelo", async () => {
    Object.assign(process.env, { EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_teste", EMAIL_FROM: "Ombrelar <nao-responda@exemplo.com.br>" });
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ id: "x" }), { status: 200 }));
    const r = await sendEmail("cliente@exemplo.com.br", { kind: "verify-email", name: "Ana", url: "https://loja/verificar?t=1" });
    expect(r).toEqual({ sent: true });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_teste");
    const body = JSON.parse(init.body as string);
    expect(body.to).toEqual(["cliente@exemplo.com.br"]);
    expect(body.subject).toContain("Confirme seu e-mail");
    expect(body.text).toContain("https://loja/verificar?t=1");
    expect(isEmailConfigured()).toBe(true);
  });
  it("erro do provedor não derruba o fluxo", async () => {
    Object.assign(process.env, { EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_teste", EMAIL_FROM: "x@y.com" });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ name: "validation_error", message: "domain not verified" }), { status: 403 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendEmail("a@b.com", { kind: "password-reset", name: "A", url: "u" })).toEqual({ sent: false, reason: "provider-error" });
  });
});
