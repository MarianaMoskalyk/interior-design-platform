import { describe, expect, it } from "vitest";
import { footprint, rectangle } from "./geometry";
import type { Opening, SceneObject } from "./geometry";
import { findIssues, polygonsOverlap } from "./validation";

const room = {
  id: "r",
  name: "Кімната",
  height: 2.7,
  points: rectangle(0, 0, 600, 450),
};
const obj = (id: string, patch: Partial<SceneObject> = {}): SceneObject => ({
  id, itemId: "sofa", name: "Диван", x: 150, y: 150, rotation: 0,
  width: 180, depth: 90, height: 80, ...patch,
});
const door = (patch: Partial<Opening> = {}): Opening => ({
  id: "d", itemId: "door-single", name: "Двері одинарні", kind: "door",
  roomId: "r", edge: 1, offset: 225, width: 90, height: 210, sill: 0, flip: false, ...patch,
});
const win = (patch: Partial<Opening> = {}): Opening => ({
  ...door(), id: "w", name: "Вікно", kind: "window", edge: 0,
  offset: 150, width: 120, height: 140, sill: 80, ...patch,
});
const kinds = (objects: SceneObject[], openings: Opening[], r = room) =>
  findIssues([r], objects, openings).map((i) => i.id.split(":")[0]);

describe("перевірка планування", () => {
  it("правильне планування — без помилок", () => {
    expect(findIssues([room], [obj("a")], [door()])).toEqual([]);
  });
  it("меблі перекривають двері", () => {
    const [issue] = findIssues([room], [obj("a", { x: 500, y: 225 })], [door()]);
    expect(issue).toMatchObject({
      severity: "error",
      message: "«Диван» перекриває «Двері одинарні»",
      ids: ["a", "d"],
    });
  });
  it("меблі поруч із дверима їм не заважають", () => {
    // двері займають y 180–270 біля правої стіни
    expect(kinds([obj("a", { x: 510, y: 135 })], [door()])).toEqual([]);
  });
  it("килим не заважає дверям і меблям", () => {
    const rug = obj("r", { itemId: "rug", x: 500, y: 225, height: 2 });
    expect(kinds([rug, obj("a")], [door()])).toEqual([]);
  });
  it.each([0, 1, 2, 3])(
    "зона дверей лежить усередині кімнати: стіна %s",
    (edge) => {
      const at = [[300, 40], [560, 225], [300, 410], [40, 225]][edge];
      const box = obj("a", { x: at[0], y: at[1], width: 60, depth: 60 });
      const d = door({ edge, offset: edge % 2 ? 225 : 300 });
      expect(kinds([box], [d])).toEqual(["door"]);
    },
  );
  it("подвійні двері потребують меншої глибини", () => {
    const far = obj("a", { x: 480, y: 225, width: 60, depth: 60 }); // x 450–510
    expect(kinds([far], [door({ width: 140 })])).toEqual([]); // стулки по 70 см
    expect(kinds([far], [door({ width: 105 })])).toEqual(["door"]);
  });
  it("об'єкти перетинаються", () => {
    expect(kinds([obj("a"), obj("b", { x: 200 })], [door()])).toEqual(["overlap"]);
  });
  it("дотик — не перетин", () => {
    expect(kinds([obj("a"), obj("b", { x: 330 })], [door()])).toEqual([]);
  });
  it("враховує справжній поворот, а не габаритну рамку", () => {
    const a = obj("a", { x: 200, y: 200, width: 200, depth: 20, rotation: 45 });
    const b = obj("b", { x: 250, y: 150, width: 30, depth: 30 });
    expect(polygonsOverlap(footprint(a), footprint(b))).toBe(false);
    expect(kinds([a, b], [door()])).toEqual([]);
  });
  it("стілець можна засунути під стіл", () => {
    const table = obj("t", { itemId: "dining-table" });
    const chair = obj("c", { itemId: "chair", width: 45, depth: 50, y: 190 });
    expect(kinds([table, chair], [door()])).toEqual([]);
  });
  it("високі меблі закривають вікно, низькі — ні", () => {
    const tall = obj("a", { y: 45, height: 200 });
    expect(kinds([tall], [door(), win()])).toEqual(["window"]);
    expect(kinds([{ ...tall, height: 80 }], [door(), win()])).toEqual([]);
  });
  it("об'єкт поза кімнатою або вищий за стелю", () => {
    expect(kinds([obj("a", { x: 20 })], [door()])).toEqual(["outside"]);
    expect(kinds([obj("a", { height: 300 })], [door()])).toEqual(["tall"]);
  });
  it("двері зачіпають одні одних", () => {
    const corner = door({ id: "e", edge: 0, offset: 550 });
    expect(kinds([], [door({ offset: 50 }), corner])).toEqual(["doors"]);
  });
  it("немає дверей — попередження", () => {
    expect(findIssues([room], [], [])[0]).toMatchObject({ severity: "warning", ids: [] });
  });
  it("помилки йдуть перед попередженнями", () => {
    expect(kinds([obj("a"), obj("b")], [])).toEqual(["overlap", "no-door"]);
  });
  it("50 об'єктів перевіряються швидше ніж за 100 мс", () => {
    const many = Array.from({ length: 50 }, (_, i) =>
      obj(String(i), { x: (i % 10) * 60, y: Math.floor(i / 10) * 90, rotation: i * 7 }),
    );
    const t = performance.now();
    findIssues([room], many, [door(), win()]);
    expect(performance.now() - t).toBeLessThan(100);
  });
});

describe("картини й штори", () => {
  const sofa = obj("s", { x: 300, y: 47 }); // упритул до стіни
  const painting = obj("p", {
    itemId: "painting", name: "Картина", x: 300, y: 2,
    width: 90, depth: 4, height: 60, elevation: 120,
  });
  it("картина над диваном йому не заважає", () => {
    expect(kinds([sofa, painting], [door()])).toEqual([]);
  });
  it("картина на рівні дивана з ним перетинається", () => {
    expect(kinds([sofa, { ...painting, elevation: 10 }], [door()])).toEqual(["overlap"]);
  });
  it("штори не закривають вікно й не перетинаються з меблями", () => {
    const curtains = obj("c", {
      itemId: "curtains", name: "Штори", x: 150, y: 7.5,
      width: 160, depth: 15, height: 250, elevation: 10,
    });
    expect(kinds([curtains, obj("a", { x: 150, y: 50, height: 120 })], [win(), door()])).toEqual(["window"]);
    expect(kinds([curtains], [win(), door()])).toEqual([]);
  });
  it("картина вища за стелю", () => {
    expect(kinds([{ ...painting, elevation: 230 }], [door()])).toEqual(["tall"]);
  });
});
