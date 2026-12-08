import { describe, expect, it } from "vitest";
import { parseProject } from "../api/projectData";
import type { SavedScene } from "../api/projectData";
import type { SceneObject } from "../editor/geometry";
import { TEMPLATES } from "../projects/templates";
import { EMPTY_PROGRESS, buildStages, moveStage, newStage, parseProgress, rescale, schedule, stagesOf } from "./stages";
import type { Stage } from "./stages";

const scene = (id: string): SavedScene =>
  parseProject(TEMPLATES.find((t) => t.id === id)!.build())!;

const obj = (itemId: string, name = itemId): SceneObject => ({
  id: crypto.randomUUID(), itemId, name, x: 100, y: 100, rotation: 0, width: 40, depth: 40, height: 40,
});

describe("етапи ремонту", () => {
  it("студія: від підготовки до прибирання в правильному порядку", () => {
    const ids = buildStages(scene("studio")).map((s) => s.id);
    expect(ids[0]).toBe("prep");
    expect(ids.at(-1)).toBe("cleaning");
    expect(ids).toEqual(expect.arrayContaining(["ceiling", "walls", "floor", "doors", "furniture"]));
    expect(ids).not.toContain("plumbing-rough");
    expect(ids.indexOf("walls")).toBeLessThan(ids.indexOf("floor"));
  });

  it("електрика й сантехніка з'являються разом із приладами", () => {
    const s = scene("studio");
    s.objects.push(obj("socket"), obj("socket"), obj("switch"), obj("bathtub", "Ванна"), obj("toilet", "Унітаз"), obj("stove", "Плита"));
    const stages = buildStages(s);
    const ids = stages.map((x) => x.id);
    expect(ids.indexOf("electric-rough")).toBeLessThan(ids.indexOf("walls"));
    expect(ids.indexOf("electric-finish")).toBeGreaterThan(ids.indexOf("floor"));
    expect(stages.find((x) => x.id === "electric-rough")!.works[0]).toMatch(/розеток 2, вимикачів 1/);
    expect(stages.find((x) => x.id === "plumbing-rough")!.works[0]).toContain("ванна, унітаз");
    expect(stages.find((x) => x.id === "fixtures")!.works[0]).toContain("плита");
  });

  it("новий ремонт додає демонтаж і вирівнювання", () => {
    const s = scene("studio");
    s.rooms[0].renovation = "new";
    const stages = buildStages(s);
    expect(stages.find((x) => x.id === "leveling")?.days).toBeGreaterThan(2);
    expect(stages[0].works[1]).toContain(s.rooms[0].name);
  });

  it("розклад пропускає неділі й рахує виконане", () => {
    const stages: Stage[] = [
      { id: "prep", title: "", works: [], days: 2 },
      { id: "walls", title: "", works: [], days: 3 },
    ];
    // 2026-12-12 — субота.
    const plan = schedule(stages, { start: "2026-12-12", done: ["prep"] });
    const iso = (t: number | null) => new Date(t!).toISOString().slice(0, 10);
    expect(plan.rows.map((r) => [iso(r.from), iso(r.to)])).toEqual([
      ["2026-12-12", "2026-12-14"],
      ["2026-12-15", "2026-12-17"],
    ]);
    expect(plan).toMatchObject({ total: 5, finished: 2 });
    expect(iso(plan.end)).toBe("2026-12-17");
    // Початок у неділю переносимо на понеділок.
    expect(iso(schedule(stages, { start: "2026-12-13", done: [] }).rows[0].from)).toBe("2026-12-14");
    expect(schedule(stages, { start: null, done: [] }).end).toBeNull();
  });

  it("зіпсований стан дає порожній", () => {
    expect(parseProgress({ start: "14.12.2026", done: ["prep", 5] })).toEqual({ ...EMPTY_PROGRESS, done: ["prep"] });
    expect(parseProgress(undefined)).toEqual(EMPTY_PROGRESS);
  });

  it("новий ремонт: стяжка й висихання, паркет довше за ламінат", () => {
    const s = scene("studio");
    s.rooms[0].renovation = "new";
    const stages = buildStages(s);
    const ids = stages.map((x) => x.id);
    expect(ids.indexOf("screed")).toBeGreaterThan(ids.indexOf("prep"));
    expect(ids.indexOf("screed")).toBeLessThan(ids.indexOf("floor"));
    const floorDays = (material: string) => {
      s.rooms[0].surfaces.floor.materialId = material;
      return buildStages(s).find((x) => x.id === "floor")!.days;
    };
    expect(floorDays("parquet")).toBeGreaterThan(floorDays("laminate"));
  });

  it("субота теж вихідний, якщо так вибрано", () => {
    const stages: Stage[] = [{ id: "prep", title: "", works: [], days: 6 }];
    // 2026-12-14 — понеділок: п’ять днів до п’ятниці, шостий — наступного понеділка.
    const plan = schedule(stages, { start: "2026-12-14", done: [], weekend: "sat-sun" });
    expect(new Date(plan.end!).toISOString().slice(0, 10)).toBe("2026-12-21");
  });

  it("власні етапи замість шаблону: додати, переставити, зберегти", () => {
    const s = scene("studio");
    const template = buildStages(s);
    const extra = newStage(template);
    expect(extra.id).toBe("custom-1");
    expect(newStage([...template, extra]).id).toBe("custom-2");
    const list = moveStage([...template, extra], extra.id, -1);
    expect(list.at(-2)!.id).toBe("custom-1");
    expect(moveStage(list, list[0].id, -1)).toBe(list);
    const progress = parseProgress({ start: null, done: [], list, weekend: "sat-sun" });
    expect(stagesOf(s, progress).map((x) => x.id)).toEqual(list.map((x) => x.id));
    expect(stagesOf(s, EMPTY_PROGRESS)).toEqual(template);
  });

  it("більше майстрів — швидше, але висихання не скорочується", () => {
    const s = scene("studio");
    s.rooms[0].renovation = "new";
    const total = (crew: number) => buildStages(s, crew).reduce((n, x) => n + x.days, 0);
    expect(total(4)).toBeLessThan(total(2));
    expect(total(1)).toBeGreaterThan(total(2));
    const leveling = (crew: number) => buildStages(s, crew).find((x) => x.id === "leveling")!;
    expect(leveling(2).wait).toBe(3);
    expect(leveling(10)).toMatchObject({ wait: 3 });
    expect(leveling(10).days).toBeLessThan(leveling(2).days);
    expect(stagesOf(s, { list: null, crew: 4 })).toEqual(buildStages(s, 4));
  });

  it("власні етапи перераховує на іншу бригаду", () => {
    const list: Stage[] = [
      { id: "leveling", title: "Шпаклівка", works: [], days: 7, wait: 3 },
      { id: "custom-1", title: "Вікна", works: [], days: 1 },
    ];
    expect(rescale(list, 2, 4).map((x) => x.days)).toEqual([5, 1]);
    expect(rescale(list, 2, 1).map((x) => x.days)).toEqual([11, 2]);
    // Туди й назад — ті самі дні: обсяг роботи зберігається.
    expect(rescale(rescale(list, 2, 4), 4, 2).map((x) => x.days)).toEqual([7, 1]);
    const s = scene("studio");
    expect(rescale(buildStages(s, 4), 4, 2)).toEqual(buildStages(s, 2));
    expect(parseProgress({ crew: 3 }).crew).toBe(3);
    expect(parseProgress({ crew: 0 }).crew).toBe(2);
    expect(parseProgress({ list: [{ ...list[0], wait: 9 }] }).list![0].wait).toBeUndefined();
  });

  it("пошкоджені власні етапи відкидає", () => {
    const ok = { id: "custom-1", title: " Вікна ", works: ["Замір", "", 5], days: 2 };
    const p = parseProgress({
      list: [ok, { ...ok }, { ...ok, id: "x", days: 0 }, { ...ok, id: "y", title: "" }, { id: "Z", title: "a", days: 1 }],
      weekend: "mon",
    });
    expect(p.list).toEqual([{ id: "custom-1", title: "Вікна", works: ["Замір"], days: 2 }]);
    expect(p.weekend).toBe("sun");
  });
});
