import { describe, expect, it } from "vitest";
import { chunks, needsRefresh, seriesByDay, sumBreakdown, sumTotals } from "@/modules/integrations/instagram/rules";

describe("Instagram", () => {
  it("quebra períodos longos em pedaços de até 30 dias", () => {
    const from = new Date("2026-10-01T03:00:00Z"), to = new Date("2026-11-01T03:00:00Z"); // 31 dias
    const c = chunks(from, to);
    expect(c).toHaveLength(2);
    expect(c[0][1] - c[0][0]).toBe(30 * 86400);
    expect(c[1][1]).toBe(to.getTime() / 1000);
    expect(chunks(from, new Date("2026-10-08T03:00:00Z"))).toHaveLength(1);
  });
  it("soma totais e quebras", () => {
    const r = [
      { data: [{ name: "views", total_value: { value: 100 } }, { name: "reach", total_value: { value: 40 } }] },
      { data: [{ name: "views", total_value: { value: 5 } }] },
    ];
    expect(sumTotals(r)).toEqual({ views: 105, reach: 40 });
    const f = [{ data: [{ name: "follows_and_unfollows", total_value: { value: 9, breakdowns: [{ dimension_keys: ["follow_type"], results: [{ dimension_values: ["FOLLOWER"], value: 7 }, { dimension_values: ["NON_FOLLOWER"], value: 2 }] }] } }] }];
    expect(sumBreakdown(f, "follows_and_unfollows")).toEqual({ FOLLOWER: 7, NON_FOLLOWER: 2 });
  });
  it("série diária: o valor é do dia anterior ao end_time", () => {
    const s = seriesByDay([{ data: [{ name: "reach", values: [{ value: 12, end_time: "2026-12-10T08:00:00+0000" }, { value: 3, end_time: "2026-12-11T08:00:00+0000" }] }] }]);
    expect(s).toEqual({ "2026-12-09": 12, "2026-12-10": 3 });
  });
  it("renova o token só perto de vencer", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    expect(needsRefresh(new Date("2026-12-20T12:00:00Z"), new Date("2026-10-21T12:00:00Z"), now)).toBe(true);
    expect(needsRefresh(new Date("2027-02-10T12:00:00Z"), new Date("2026-12-12T12:00:00Z"), now)).toBe(false);
    expect(needsRefresh(new Date("2026-12-13T12:00:00Z"), new Date("2026-10-14T12:00:00Z"), now)).toBe(false); // já venceu
  });
});
