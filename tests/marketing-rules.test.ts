import { describe, expect, it } from "vitest";
import { cleanPath, deviceOf, isBot, mkRange, productSlugOf, sourceOf, spDay } from "@/modules/marketing/rules";

const H = "sistema-ombrelones.vercel.app";
describe("contador de acessos", () => {
  it("classifica a origem", () => {
    expect(sourceOf("https://www.google.com.br/", null, H).source).toBe("google");
    expect(sourceOf("https://l.instagram.com/?u=x", null, H).source).toBe("instagram");
    expect(sourceOf("https://m.facebook.com/", null, H).source).toBe("facebook");
    expect(sourceOf("", null, H).source).toBe("direto");
    expect(sourceOf(`https://${H}/produtos`, null, H).source).toBe("interno");
    expect(sourceOf("https://blog.qualquer.com/post", null, H)).toEqual({ source: "outros sites", refHost: "blog.qualquer.com" });
    expect(sourceOf("https://www.google.com/", "Instagram", H).source).toBe("instagram"); // utm vence
    expect(sourceOf(null, "zap", H).source).toBe("whatsapp");
  });
  it("aparelho e robôs", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148")).toBe("celular");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; SM-X200) Safari")).toBe("tablet");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120")).toBe("computador");
    expect(isBot("Googlebot/2.1")).toBe(true);
    expect(isBot("WhatsApp/2.23.1")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot("Mozilla/5.0 (iPhone) Safari")).toBe(false);
  });
  it("caminhos", () => {
    expect(cleanPath("/produtos/base-elos?x=1#a")).toBe("/produtos/base-elos");
    expect(cleanPath("/admin/marketing")).toBeNull();
    expect(cleanPath("/api/t")).toBeNull();
    expect(cleanPath("https://x.com/")).toBeNull();
    expect(cleanPath("/produtos/")).toBe("/produtos");
    expect(productSlugOf("/produtos/base-elos")).toBe("base-elos");
    expect(productSlugOf("/produtos")).toBeNull();
  });
  it("períodos no horário de Brasília", () => {
    const now = new Date("2026-12-14T02:00:00Z"); // 13/12 23h em Brasília
    expect(spDay(now)).toBe("2026-12-13");
    const h = mkRange("hoje", now);
    expect(h.from.toISOString()).toBe("2026-12-13T03:00:00.000Z");
    expect(h.to.toISOString()).toBe("2026-12-14T03:00:00.000Z");
    expect(h.prevFrom.toISOString()).toBe("2026-12-12T03:00:00.000Z");
    const s = mkRange("7d", now);
    expect((s.to.getTime() - s.from.getTime()) / 86_400_000).toBe(7);
    expect(s.prevTo.getTime()).toBe(s.from.getTime());
    const mp = mkRange("mes-passado", new Date("2026-12-14T15:00:00Z"));
    expect(mp.from.toISOString()).toBe("2026-11-01T03:00:00.000Z");
    expect(mp.to.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(mp.prevFrom.toISOString()).toBe("2026-10-01T03:00:00.000Z");
    const m = mkRange("mes", new Date("2026-12-14T15:00:00Z"));
    expect(m.from.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(m.prevTo.toISOString()).toBe("2026-11-15T03:00:00.000Z"); // mesmos 14 dias do mês anterior
  });
});
