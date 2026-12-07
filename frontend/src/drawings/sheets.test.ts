import { describe, expect, it } from "vitest";
import { rectangle } from "../editor/geometry";
import type { Opening, SceneObject } from "../editor/geometry";
import { electricRows, furnitureRows, openingRows } from "./sheets";

const rooms = [
  { id: "a", name: "Кухня", height: 2.7, points: rectangle(0, 0, 300, 300) },
  { id: "b", name: "Кімната", height: 2.7, points: rectangle(300, 0, 400, 300) },
];

const opening = (id: string, kind: Opening["kind"], roomId = "a", edge = 0): Opening => ({
  id, itemId: kind, name: kind, kind, roomId, edge, offset: 100, width: 90, height: 210, sill: kind === "window" ? 90 : 0, flip: false,
});

const obj = (id: string, itemId: string, x: number): SceneObject => ({
  id, itemId, name: itemId, x, y: 150, rotation: 0, width: 50, depth: 50, height: 50,
});

describe("креслення", () => {
  it("позначає прорізи за видом: Д, В, П", () => {
    const rows = openingRows(
      [opening("w1", "window"), opening("d1", "door"), opening("d2", "door", "b", 2), opening("p1", "opening")],
      rooms,
    );
    expect(rows.map((r) => r.mark)).toEqual(["Д1", "Д2", "В1", "П1"]);
    expect(rows[1]).toMatchObject({ room: "Кімната", wall: 3 });
    expect(rows[2].sill).toBe(90);
  });

  it("меблі нумерує, а електрику лишає плану електрики", () => {
    const objects = [obj("s", "sofa", 100), obj("r", "socket", 50), obj("t", "table", 500)];
    const rows = furnitureRows(objects, rooms);
    expect(rows.map((r) => [r.mark, r.name, r.room])).toEqual([
      [1, "sofa", "Кухня"],
      [2, "table", "Кімната"],
    ]);
  });

  it("рахує електроточки по кімнатах", () => {
    const objects = [
      obj("1", "socket", 50),
      obj("2", "socket", 60),
      obj("3", "socket-double", 500),
      obj("4", "switch", 70),
      obj("5", "ceiling-lamp", 150),
      obj("6", "sofa", 100),
    ];
    expect(electricRows(objects, rooms)).toEqual([
      { room: "Кухня", sockets: 2, doubles: 0, switches: 1, lamps: 1 },
      { room: "Кімната", sockets: 0, doubles: 1, switches: 0, lamps: 0 },
    ]);
  });
});
