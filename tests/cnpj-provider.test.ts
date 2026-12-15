import { describe, expect, it } from "vitest";

describe("BrasilAPI (/api/cnpj/v1)", () => {
  it("lê situação, endereço solto e telefone", async () => {
    const { mapResponse } = await import("@/modules/integrations/cnpj/http-provider");
    const r = mapResponse("43945764000162", {
      razao_social: "EMPRESA [TESTE] LTDA", nome_fantasia: "TESTE", situacao_cadastral: 2, descricao_situacao_cadastral: "ATIVA",
      cnae_fiscal: 4789099, cnae_fiscal_descricao: "Comércio varejista", descricao_tipo_de_logradouro: "RUA", logradouro: "DAS FLORES",
      numero: "10", complemento: "", bairro: "CENTRO", municipio: "CLAUDIO", uf: "MG", cep: "35530000", ddd_telefone_1: "37 99999999", email: null,
    });
    expect(r.registrationStatus).toBe("ATIVA");
    expect(r.legalName).toBe("EMPRESA [TESTE] LTDA");
    expect(r.address).toMatchObject({ zipCode: "35530000", street: "RUA DAS FLORES", number: "10", district: "CENTRO", city: "CLAUDIO", state: "MG" });
    expect(r.phone).toBe("3799999999");
  });
});

describe("BrasilAPI com reserva no CNPJá", () => {
  it("se a BrasilAPI falhar, consulta a API pública do CNPJá", async () => {
    const { HttpCnpjProvider } = await import("@/modules/integrations/cnpj/http-provider");
    const calls: string[] = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      calls.push(new URL(url).host);
      if (url.includes("brasilapi")) return new Response("{}", { status: 403 });
      return new Response(JSON.stringify({ company: { name: "EMPRESA [TESTE] LTDA" }, alias: null, status: { text: "Ativa" }, address: { zip: "35530000", street: "Rua A", number: "1", district: "Centro", city: "Cláudio", state: "MG" } }), { status: 200 });
    }) as typeof fetch;
    try {
      const r = await new HttpCnpjProvider("brasilapi", "https://brasilapi.com.br/api/cnpj/v1").lookup("43945764000162");
      expect(calls).toEqual(["brasilapi.com.br", "open.cnpja.com"]);
      expect(r?.registrationStatus).toBe("ATIVA");
      expect(r?.legalName).toBe("EMPRESA [TESTE] LTDA");
      expect(r?.address?.city).toBe("Cláudio");
    } finally { globalThis.fetch = orig; }
  });
});
