import { describe, expect, it } from "vitest";
import { parseProject } from "../api/projectData";
import type { SavedScene } from "../api/projectData";
import type { SceneObject } from "../editor/geometry";
import { TEMPLATES } from "../projects/templates";
import { buildStages, parseProgress, schedule } from "./stages";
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
    expect(parseProgress({ start: "14.12.2026", done: ["prep", 5] })).toEqual({ start: null, done: ["prep"] });
    expect(parseProgress(undefined)).toEqual({ start: null, done: [] });
  });
});
