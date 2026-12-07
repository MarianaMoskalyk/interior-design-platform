import { describe, expect, it } from "vitest";
import type { EstimateList, MaterialRow } from "./estimateList";
import {
  EMPTY_SHOPPING,
  parseShopping,
  pruned,
  shoppingRows,
  shoppingTotals,
  withEntry,
} from "./shopping";

const material = (over: Partial<MaterialRow>): MaterialRow => ({
  roomId: "main",
  room: "Кімната",
  surface: "wall",
  material: "Фарба",
  unit: "відро",
  scope: "уся поверхня",
  coats: 2,
  area: 30,
  areaWithReserve: 33,
  quantity: 3,
  price: 1000,
  ownPrice: false,
  cost: 3000,
  labor: null,
  ...over,
});

const estimate: EstimateList = {
  rooms: [{ id: "main", name: "Кімната", area: 12, total: 3000 }],
  materials: [
    material({}),
    material({ surface: "floor", material: null, quantity: null, price: null, cost: null }),
  ],
  items: [{ name: "Стілець", width: 40, depth: 40, height: 90, count: 4 }],
  openings: [{ name: "Двері", width: 80, depth: null, height: 200, count: 1 }],
  openingsArea: 1.6,
  total: 3000,
  labor: null,
  grandTotal: 3000,
  region: null,
  hasUnknownCost: false,
  hasMissing: true,
};

describe("список покупок", () => {
  it("бере матеріали з кошторису, а меблі й двері — з цінами користувача", () => {
    const rows = shoppingRows(estimate, EMPTY_SHOPPING);
    expect(rows.map((r) => [r.kind, r.title, r.amount])).toEqual([
      ["material", "Фарба", "3 відро"],
      ["item", "Стілець", "4 шт."],
      ["opening", "Двері", "1 шт."],
    ]);
    expect(rows[0]).toMatchObject({ editable: false, cost: 3000, detail: "Стіни" });
    expect(rows[2].detail).toBe("80 × 200 см");
    expect(rows[1].cost).toBeNull();
  });

  it("рахує заплановане, куплене й бюджет", () => {
    let s = withEntry(EMPTY_SHOPPING, "i:Стілець:40:40:90", { price: 1250.5 });
    s = withEntry(s, "m:main:wall", { bought: true });
    s = { ...s, budget: 7000 };
    const rows = shoppingRows(estimate, s);
    expect(rows[1].cost).toBe(5002);
    expect(shoppingTotals(rows, s.budget)).toEqual({
      planned: 8002,
      bought: 3000,
      left: 5002,
      unknown: 1, // двері без ціни
      budget: 7000,
      over: 1002,
    });
  });

  it("не зберігає порожніх записів і викидає зниклі рядки", () => {
    const s = withEntry(EMPTY_SHOPPING, "m:main:wall", { bought: true });
    expect(withEntry(s, "m:main:wall", { bought: false }).entries).toEqual({});
    const old = withEntry(s, "i:Шафа:100:60:200", { price: 9000 });
    expect(Object.keys(pruned(old, shoppingRows(estimate, old)).entries)).toEqual([
      "m:main:wall",
    ]);
  });

  it("зіпсовані дані з сервера дають порожній список", () => {
    expect(parseShopping(null)).toEqual(EMPTY_SHOPPING);
    expect(
      parseShopping({ budget: -5, entries: { a: { bought: "так" }, b: { bought: true, price: 10 } } }),
    ).toEqual({ budget: null, entries: { b: { price: 10, bought: true } } });
  });
});
