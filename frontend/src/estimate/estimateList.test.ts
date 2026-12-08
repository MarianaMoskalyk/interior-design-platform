import { describe, expect, it } from "vitest";
import { emptyProject, parseProject } from "../api/projectData";
import type { SavedScene } from "../api/projectData";
import { TEMPLATES } from "../projects/templates";
import { buildEstimate, fileName, toCsv, totalLabel } from "./estimateList";

const scene = (id: string): SavedScene =>
  parseProject(TEMPLATES.find((t) => t.id === id)!.build())!;

describe("buildEstimate", () => {
  it("рахує студію за цінами каталогу", () => {
    const e = buildEstimate(scene("studio"));
    expect(e.materials.map((m) => [m.surface, m.quantity, m.cost])).toEqual([
      ["wall", 7, 2170],
      ["ceiling", 4, 1140],
      ["floor", 18, 21420],
      // 24 м − 0,9 м дверей = 23,1 м; × 1,1 / 2,4 м → 11 планок × 270
      ["baseboard", 11, 2970],
    ]);
    expect(e.total).toBe(27700);
    expect(totalLabel(e)).toBe("Разом");
  });

  it("об'єднує однакові предмети, але не різні за розміром", () => {
    const s = scene("studio");
    const chairs = (x: SavedScene) =>
      buildEstimate(x).items.filter((i) => i.name === "Стілець");
    expect(chairs(s)).toMatchObject([{ count: 4 }]);
    const first = s.objects.findIndex((o) => o.name === "Стілець");
    s.objects = s.objects.map((o, i) => (i === first ? { ...o, width: 60 } : o));
    expect(chairs(s).map((c) => c.count).sort()).toEqual([1, 3]);
  });

  it("враховує власну ціну", () => {
    const s = scene("studio");
    s.rooms[0].surfaces.wall.customPrice = 100;
    const wall = buildEstimate(s).materials[0];
    expect(wall).toMatchObject({ price: 100, ownPrice: true, cost: 700 });
  });

  it("плінтус без матеріалу не робить суму неповною", () => {
    const s = scene("studio");
    s.rooms[0].surfaces.baseboard.materialId = null;
    const e = buildEstimate(s);
    expect(e.materials.map((m) => m.surface)).not.toContain("baseboard");
    expect(e).toMatchObject({ total: 24730, hasMissing: false });
  });

  it("без матеріалів сума неповна", () => {
    const e = buildEstimate(parseProject(emptyProject())!);
    expect(e).toMatchObject({ total: 0, hasMissing: true, items: [] });
    expect(e.openings).toMatchObject([{ count: 1, depth: null }]);
    expect(totalLabel(e)).toBe("Разом, неповна сума");
  });

  it("матеріал без ціни робить суму неповною", () => {
    const s = scene("studio");
    s.rooms[0].surfaces.floor.materialId = "microcement";
    const e = buildEstimate(s);
    expect(e.hasUnknownCost).toBe(true);
    expect(e.total).toBe(6280); // стіни, стеля й плінтус
  });
});

describe("кілька кімнат", () => {
  it("матеріали кожної кімнати окремо, сума спільна", () => {
    const s = scene("studio");
    const points = s.rooms[0].points.map((p) => ({ x: p.x + 712, y: p.y }));
    s.rooms.push({ ...s.rooms[0], id: "b", name: "Друга", points });
    const e = buildEstimate(s);
    expect(e.materials).toHaveLength(8);
    expect(e.rooms.map((r) => [r.name, r.area])).toEqual([["Студія", 35], ["Друга", 35]]);
    expect(e.total).toBe(27700 + e.rooms[1].total);
    const csv = toCsv("x", e);
    expect(csv).toContain("Кімната;Поверхня;Матеріал");
    expect(csv).toContain("Друга;Підлога;");
  });
});

describe("toCsv", () => {
  it("екранує назви й не дає виконати формулу", () => {
    const s = scene("studio");
    s.objects = [{ ...s.objects[0], name: '=A1;"x"' }];
    const csv = toCsv("Дім; 1", buildEstimate(s));
    expect(csv.startsWith("﻿Проєкт;\"Дім; 1\"\r\n")).toBe(true);
    expect(csv).toContain(`"'=A1;""x""";`);
    expect(csv).toContain("Стіни;Фарба для стін;уся поверхня;1;60,39;66,43;7;л;310;2170");
  });

  it("назва файлу без заборонених символів", () => {
    expect(fileName("Дім/кухня: 1?")).toBe("Кошторис Дім кухня  1.csv");
  });
});

describe("обсяг робіт доходить до кошторису", () => {
  it("плитка на вибраних стінах смугою і рапорт шпалер", () => {
    const s = scene("studio");
    const room = s.rooms[0];
    room.surfaces.tile = { ...room.surfaces.tile, materialId: "tile-metro", walls: [0], band: { from: 0, to: 100 } };
    const one = buildEstimate(s).materials.find((m) => m.surface === "tile")!;
    room.surfaces.tile = { ...room.surfaces.tile, walls: null };
    const all = buildEstimate(s).materials.find((m) => m.surface === "tile")!;
    expect(one.area).toBeLessThan(all.area);
    expect(one.scope).toBe("стіна 1");

    room.surfaces.wall = { ...room.surfaces.wall, materialId: "wallpaper" };
    const plain = buildEstimate(s).materials.find((m) => m.surface === "wall")!;
    room.surfaces.wall = { ...room.surfaces.wall, rapport: 64 };
    const pattern = buildEstimate(s).materials.find((m) => m.surface === "wall")!;
    expect(plain.strips?.rapport).toBe(0);
    expect(pattern.strips?.rapport).toBe(64);
    expect(pattern.strips!.length).toBeGreaterThan(plain.strips!.length);
  });
});
