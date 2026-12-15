import { describe, expect, it } from "vitest";
import { cleanTags, normalizeSearch, searchTerms, singular, termForms } from "@/modules/catalog/search";

describe("busca da loja", () => {
  it("ignora acentos e maiúsculas", () => {
    expect(normalizeSearch("AÇO Alumínio Lâmpada")).toBe("aco aluminio lampada");
    expect(searchTerms("aço")).toEqual(["aco"]);
  });
  it("tira palavras vazias e separa hífen", () => {
    expect(searchTerms("ombrelone de madeira")).toEqual(["ombrelone", "madeira"]);
    expect(searchTerms("guarda-sóis")).toEqual(["guarda", "sois"]);
  });
  it("reduz plural simples, sem mexer em números e códigos", () => {
    expect(singular("madeiras")).toBe("madeira");
    expect(singular("centrais")).toBe("central");
    expect(singular("jardins")).toBe("jardim");
    expect(singular("luzes")).toBe("luz");
    expect(searchTerms("capas 2,70 PA5005015")).toEqual(["capas", "2,70", "pa5005015"]);
  });
  it("aceita singular e plural nos dois sentidos", () => {
    expect(termForms("centrais")).toEqual(expect.arrayContaining(["centrais", "central"]));
    expect(termForms("central")).toEqual(expect.arrayContaining(["central", "centrais"]));
    expect(termForms("madeiras")).toEqual(expect.arrayContaining(["madeira"]));
    expect(termForms("sois")).toEqual(expect.arrayContaining(["sol"]));
    expect(termForms("2,70")).toEqual(["2,70"]);
  });
  it("limpa as palavras-chave do cadastro", () => {
    expect(cleanTags(" madeira, Aço,aco ,, piscina;varanda ")).toBe("madeira, Aço, piscina, varanda");
    expect(cleanTags("  ")).toBeNull();
  });
});
