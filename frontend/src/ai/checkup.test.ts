import { describe, expect, it } from "vitest";
import { emptyProject, parseProject } from "../api/projectData";
import type { SavedScene } from "../api/projectData";
import { buildEstimate } from "../estimate/estimateList";
import { TEMPLATES } from "../projects/templates";
import { checkProject, summarize } from "./checkup";

const scene = (id: string): SavedScene =>
  parseProject(TEMPLATES.find((t) => t.id === id)!.build())!;
const check = (s: SavedScene) => checkProject(s, buildEstimate(s));

describe("перевірка проєкту без AI", () => {
  it("у готовому шаблоні все гаразд", () => {
    expect(check(scene("studio"))).toEqual([
      { severity: "ok", text: "Помилок не знайдено, матеріали вибрано" },
    ]);
  });

  it("порожня кімната: немає матеріалів, меблів і вікон", () => {
    const texts = check(parseProject(emptyProject())!).map((f) => f.text);
    expect(texts).toContain("Не вибрано матеріал: підлога");
    expect(texts).toContain("У проєкті ще немає меблів");
    expect(texts).toContain("У проєкті немає жодного вікна");
  });

  it("помилки розстановки йдуть першими, кімнату названо", () => {
    const s = scene("studio");
    const points = s.rooms[0].points.map((p) => ({ x: p.x + 712, y: p.y }));
    s.rooms.push({ ...s.rooms[0], id: "b", name: "Друга", points });
    s.rooms[1].surfaces = {
      ...s.rooms[1].surfaces,
      ceiling: { ...s.rooms[1].surfaces.ceiling, materialId: null },
    };
    s.objects.push({ ...s.objects[0], id: "copy" }); // на тому самому місці
    const found = check(s);
    expect(found[0].severity).toBe("error");
    expect(found.map((f) => f.text)).toEqual(
      expect.arrayContaining([
        "Не вибрано матеріал: стеля («Друга»)",
        "Без меблів: «Друга»",
      ]),
    );
  });

  it("підсумок для помічника", () => {
    const s = scene("studio");
    expect(summarize(s, buildEstimate(s))).toMatchObject({
      rooms: 1,
      area: 35,
      chosen: 3,
      surfaces: 3,
    });
  });
});
