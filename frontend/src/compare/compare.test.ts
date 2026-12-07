import { describe, expect, it } from "vitest";
import { parseProject } from "../api/projectData";
import type { SavedScene } from "../api/projectData";
import { TEMPLATES } from "../projects/templates";
import { compareProjects, variantName } from "./compare";

const scene = (id: string): SavedScene =>
  parseProject(TEMPLATES.find((t) => t.id === id)!.build())!;

describe("порівняння варіантів", () => {
  it("однакові проєкти не мають кращого й різних предметів", () => {
    const c = compareProjects(scene("studio"), scene("studio"));
    expect(c.metrics.every((m) => m.better === null && m.a === m.b)).toBe(true);
    expect(c.materials.every((m) => m.same)).toBe(true);
    expect(c.items).toEqual([]);
  });

  it("показує дешевший варіант, інший матеріал і різні меблі", () => {
    const a = scene("studio");
    const b = scene("studio");
    b.rooms[0].surfaces.floor.materialId = "parquet";
    b.objects = b.objects.filter((o) => o.name !== "Стілець");
    const c = compareProjects(a, b);
    const cost = c.metrics.find((m) => m.label === "Матеріали")!;
    expect(cost.better).toBe(cost.a < cost.b ? "a" : "b");
    const floor = c.materials.find((m) => m.label === "Підлога")!;
    expect(floor).toMatchObject({ same: false, b: "Паркет дубовий" });
    expect(c.items).toEqual([["Стілець", 4, 0]]);
  });

  it("дає варіантам наступну літеру", () => {
    expect(variantName("Кухня", ["Кухня"])).toBe("Кухня (варіант B)");
    expect(variantName("Кухня (варіант B)", ["Кухня", "Кухня (варіант B)"])).toBe("Кухня (варіант C)");
    const long = "я".repeat(100);
    expect(variantName(long, [])).toHaveLength(100);
    expect(variantName(long, [])).toMatch(/\(варіант B\)$/);
  });
});
