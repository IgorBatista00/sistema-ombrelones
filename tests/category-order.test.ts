import { describe, expect, it } from "vitest";
import { categoryRank } from "@/modules/pricing/category-order";

describe("ordem das categorias na tabela", () => {
  it("segue a ordem de importância", () => {
    const cats = ["Camping", "Bases e acessórios", "Ombrelones centrais", "Ombrelones com LED", "Ombrelones laterais", "Outros"];
    expect([...cats].sort((a, b) => categoryRank(a) - categoryRank(b))).toEqual(["Ombrelones laterais", "Ombrelones com LED", "Ombrelones centrais", "Bases e acessórios", "Camping", "Outros"]);
    expect(categoryRank("Ombrelone Lateral")).toBe(1); expect(categoryRank("OMBRELONES CENTRAIS")).toBe(3); expect(categoryRank("Acessórios")).toBe(4);
  });
});
