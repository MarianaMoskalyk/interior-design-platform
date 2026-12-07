import { describe, expect, it } from "vitest";
import { estimateScene } from "./useEstimate";
import { holesIn, nearestWall, placeOpening, rectangle, settle } from "./geometry";
import type { Opening, RoomShape, SceneObject } from "./geometry";
import { roomsProblem, shapeProblem, signedArea } from "./polygon";
import * as edit from "./roomEdit";
import type { Edited, Layout } from "./roomEdit";
import { findIssues } from "./validation";

const room = (id: string, points = rectangle(0, 0, 600, 400)): RoomShape => ({
  id,
  name: id,
  height: 2.7,
  points,
});
const obj = (patch: Partial<SceneObject> = {}): SceneObject => ({
  id: "o", itemId: "sofa", name: "Диван", x: 300, y: 200, rotation: 0,
  width: 180, depth: 90, height: 80, ...patch,
});
const door = (patch: Partial<Opening> = {}): Opening => ({
  id: "d", itemId: "door-single", name: "Двері", kind: "door", roomId: "a",
  edge: 0, offset: 300, width: 90, height: 210, sill: 0, flip: false, ...patch,
});
const layout = (patch: Partial<Layout> = {}): Layout => ({
  rooms: [room("a")],
  objects: [],
  openings: [],
  ...patch,
});
const ok = (e: Edited) => {
  expect(e.error).toBeNull();
  return e.layout!;
};
const corners = (l: Layout, i = 0) => l.rooms[i].points.map((p) => [p.x, p.y]);
// Г-подібна: без правої нижньої чверті.
const L_SHAPE = [[0, 0], [600, 0], [600, 200], [300, 200], [300, 400], [0, 400]]
  .map(([x, y]) => ({ x, y }));

describe("розміри стін", () => {
  it("довжина стіни прямокутника змінює й протилежну", () => {
    const l = ok(edit.setWallLength(layout(), "a", 0, 700));
    expect(corners(l)).toEqual([[0, 0], [700, 0], [700, 400], [0, 400]]);
  });
  it("рух стіни подовжує сусідні", () => {
    const l = ok(edit.moveWall(layout(), "a", 2, 50));
    expect(corners(l)).toEqual([[0, 0], [600, 0], [600, 450], [0, 450]]);
    expect(corners(ok(edit.moveWall(layout(), "a", 3, 50)))[0]).toEqual([-50, 0]);
  });
  it("половина стіни висувається сходинкою і повертається назад", () => {
    const split = ok(edit.splitWall(layout(), "a", 0));
    expect(split.rooms[0].points).toHaveLength(5);
    const out = ok(edit.moveWall(split, "a", 1, 100));
    expect(corners(out)).toEqual([
      [0, 0], [300, 0], [300, -100], [600, -100], [600, 400], [0, 400],
    ]);
    const back = ok(edit.moveWall(out, "a", 2, -100));
    expect(corners(back)).toEqual(corners(split));
  });
  it("останню стіну теж можна зсунути сходинкою", () => {
    const split = ok(edit.splitWall(layout(), "a", 3));
    const out = ok(edit.moveWall(split, "a", 4, 100));
    expect(corners(out)).toEqual([
      [-100, 0], [600, 0], [600, 400], [0, 400], [0, 200], [-100, 200],
    ]);
  });
  it("кут можна пересунути, а зайвий — прибрати", () => {
    const l = ok(edit.moveCorner(layout(), "a", 2, { x: 500, y: 300 }));
    expect(corners(l)[2]).toEqual([500, 300]);
    const t = ok(edit.removeCorner(l, "a", 2));
    expect(t.rooms[0].points).toHaveLength(3);
    expect(edit.removeCorner(t, "a", 0).error).toContain("3 кути");
  });
  it("неможливі форми відхиляються", () => {
    expect(edit.moveWall(layout(), "a", 2, -395).error).toContain("Довжина");
    expect(edit.moveCorner(layout(), "a", 0, { x: 700, y: 300 }).error).toBeTruthy();
    expect(edit.setWallLength(layout(), "a", 0, 2100).error).toBeTruthy();
    expect(shapeProblem(rectangle(0, 0, 90, 90))).toContain("1 м²");
  });
  it("двері й меблі лишаються на місці, а ті, що заважають, відсуваються", () => {
    const l = layout({
      openings: [door(), door({ id: "e", edge: 2, offset: 100 })],
      objects: [obj(), obj({ id: "p", x: 510, y: 355 })],
    });
    const next = ok(edit.moveWall(l, "a", 3, 100)); // ліву стіну назовні
    expect(next.openings.map((o) => o.offset)).toEqual([400, 100]);
    expect(next.objects[0]).toBe(l.objects[0]);
    const narrow = ok(edit.moveWall(l, "a", 1, -100));
    expect(narrow.objects[1]).toMatchObject({ x: 410, y: 355 });
    expect(edit.setWallLength(l, "a", 0, 80).error).toBeTruthy();
  });
  it("двері переходять на правильну частину поділеної стіни", () => {
    const l = layout({
      openings: [door({ offset: 100 }), door({ id: "e", offset: 500 })],
    });
    const s = ok(edit.splitWall(l, "a", 0));
    expect(s.openings.map((o) => [o.edge, o.offset])).toEqual([[0, 100], [1, 200]]);
    const back = ok(edit.removeCorner(s, "a", 1));
    expect(back.openings.map((o) => [o.edge, o.offset])).toEqual([[0, 100], [0, 500]]);
  });
  it("висоту не можна зробити нижчою за двері", () => {
    const l = layout({ openings: [door()] });
    expect(edit.setRoomHeight(l, "a", 2).error).toContain("Двері");
    expect(ok(edit.setRoomHeight(l, "a", 3)).rooms[0].height).toBe(3);
  });
});

describe("кілька кімнат", () => {
  const two = () => ok(edit.addRoom(layout(), room("b", rectangle(0, 0, 300, 400)), "a"));

  it("нова стає поруч через стіну 12 см", () => {
    expect(corners(two(), 1)[0]).toEqual([612, 0]);
    let l = two();
    for (let i = 0; i < 10; i++)
      l = ok(edit.addRoom(l, room(`r${i}`, rectangle(0, 0, 300, 400)), "a"));
    expect(roomsProblem(l.rooms)).toBeNull();
  });
  it("кімнати не наїжджають одна на одну", () => {
    expect(edit.moveWall(two(), "a", 1, 50).error).toContain("близько");
    expect(edit.moveRoom(two(), "b", -300, 0).error).toContain("близько");
    expect(roomsProblem([room("a"), room("b", rectangle(100, 100, 200, 200))])).toBeTruthy();
  });
  it("рухається й видаляється разом із меблями", () => {
    const l = { ...two(), objects: [obj(), obj({ id: "p", x: 760 })] };
    const moved = ok(edit.moveRoom(l, "b", 0, 100));
    expect(moved.objects.map((o) => o.y)).toEqual([200, 300]);
    const left = ok(edit.removeRoom(l, "b"));
    expect(left.objects.map((o) => o.id)).toEqual(["o"]);
    expect(edit.removeRoom(left, "a").error).toBeTruthy();
  });
  it("прилипає до сусідньої кімнати", () => {
    const l = ok(edit.moveRoom(two(), "b", 200, 0));
    expect(edit.snapRoom(l, "b", { x: -196, y: 4 })).toEqual({ x: -200, y: 0 });
    expect(edit.snapWall(l, "a", 1, 193)).toBe(200);
  });
  it("двері на спільній стіні пробивають обидві й одну не можна поставити на другу", () => {
    const { rooms } = two();
    const d = door({ edge: 1, offset: 100 });
    expect(holesIn(rooms[1], 3, [d], rooms)).toMatchObject([{ from: 255, to: 345 }]);
    const twin = door({ id: "e", roomId: "b", edge: 3, offset: 300 });
    expect(placeOpening(twin, [d], rooms)!.offset).toBe(210);
    const issues = findIssues(rooms, [], [d]);
    expect(issues).toEqual([]);
    expect(findIssues(rooms, [], [door()]).map((i) => i.id)).toEqual(["no-door:b"]);
  });
  it("кошторис віднімає спільні двері від стін обох кімнат", () => {
    const { rooms } = two();
    const none = { materialId: null, color: "#ffffff", customPrice: null, coats: 1, walls: null, area: null };
    const surfaces = { floor: none, wall: none, tile: none, ceiling: none, baseboard: none, primer: none, putty: none };
    const all = rooms.map((r) => ({ ...r, surfaces, renovation: "refresh" as const }));
    const areas = (openings: Opening[]) =>
      estimateScene({ rooms: all, openings }).rooms.map(
        (r) => r.estimate.surfaces.wall.area,
      );
    expect(areas([])).toEqual([54, 37.8]);
    expect(areas([door({ edge: 1, offset: 100 })])).toEqual([52.11, 35.91]);
  });
});

describe("меблі в кімнаті довільної форми", () => {
  it("не заходять у виріз", () => {
    expect(settle(obj({ x: 290, y: 300 }), L_SHAPE)).toMatchObject({ x: 210, y: 300 });
    expect(settle(obj({ x: 500, y: 180 }), L_SHAPE)).toMatchObject({ x: 500, y: 155 });
  });
  it("стають уздовж скошеної стіни", () => {
    const slanted = [[0, 0], [600, 0], [600, 600]].map(([x, y]) => ({ x, y }));
    const placed = settle(obj({ x: 250, y: 220, rotation: 45, depth: 60 }), slanted)!;
    // центр на відстані половини глибини від стіни y = x
    expect((placed.x - placed.y) / Math.SQRT2).toBeCloseTo(30, 0);
  });
  it("попередження, якщо об'єкт поза контуром", () => {
    const l = [room("a", L_SHAPE)];
    expect(findIssues(l, [obj({ x: 300, y: 300 })], [door()])[0].id).toBe("outside:o");
    expect(findIssues(l, [obj({ x: 120, y: 300 })], [door()])).toEqual([]);
  });
  it("площа й найближча стіна", () => {
    expect(signedArea(L_SHAPE)).toBe(180_000);
    expect(nearestWall({ x: 290, y: 300 }, [room("a", L_SHAPE)])).toEqual({
      roomId: "a", edge: 3, offset: 100,
    });
  });
});
