import { describe, expect, it } from "vitest";
import { expandKitLines, kitAvailable, kitCost } from "@/modules/products/kit-rules";

const c = (onHand: number, reserved = 0, quantity = 1, x: Partial<{ madeToOrder: boolean; unavailable: boolean }> = {}) => ({ variantId: String(Math.random()), quantity, madeToOrder: false, unavailable: false, onHand, reserved, ...x });
describe("conjuntos do site", () => {
  it("estoque do conjunto = o item que acabar primeiro", () => {
    expect(kitAvailable([c(10), c(4)])).toBe(4);
    expect(kitAvailable([c(10, 3), c(20, 0, 2)])).toBe(7);
    expect(kitAvailable([c(10), c(0)])).toBe(0);
    expect(kitAvailable([c(5), c(0, 0, 1, { madeToOrder: true })])).toBe(5);
    expect(kitAvailable([c(5), c(9, 0, 1, { unavailable: true })])).toBe(0);
    expect(kitAvailable([c(0, 0, 1, { madeToOrder: true })])).toBeNull();
  });
  it("pedido do conjunto vira os itens, somando repetidos", () => {
    const kits = new Map([["KIT", [{ variantId: "OMB", quantity: 1, sku: "O", madeToOrder: false }, { variantId: "BASE", quantity: 1, sku: "B", madeToOrder: false }]]]);
    const r = expandKitLines([{ variantId: "KIT", quantity: 2, sku: "K", madeToOrder: false }, { variantId: "BASE", quantity: 1, sku: "B", madeToOrder: false }], kits);
    expect(r.map((x) => [x.variantId, x.quantity])).toEqual([["OMB", 2], ["BASE", 3]]);
  });
  it("custo = soma dos itens", () => {
    expect(kitCost([{ costCents: 55697, quantity: 1 }, { costCents: 10500, quantity: 1 }])).toBe(66197);
    expect(kitCost([{ costCents: 100, quantity: 2 }, { costCents: null, quantity: 1 }])).toBeNull();
  });
});
