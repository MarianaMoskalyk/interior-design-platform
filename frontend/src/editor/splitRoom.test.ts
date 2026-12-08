import { describe, expect, it } from "vitest";
import { rectangle, roomArea } from "./geometry";
import type { Opening, RoomShape } from "./geometry";
import { roomsProblem } from "./polygon";
import type { Layout } from "./roomEdit";
import { splitRoom } from "./splitRoom";

type R = RoomShape & { name: string };
const room: R = {
  id: "a",
  name: "Кімната",
  points: rectangle(0, 0, 600, 400),
  height: 2.7,
} as R;
const door: Opening = {
  id: "d",
  itemId: "door",
  name: "Двері",
  kind: "door",
  roomId: "a",
  edge: 2, // південна стіна, йде зі сходу на захід
  offset: 100, // тобто x = 500
  width: 90,
  height: 210,
  sill: 0,
  flip: false,
};
const layout = (openings: Opening[] = []): Layout<R> => ({
  rooms: [room],
  objects: [],
  openings,
});
const make = (from: R, points: R["points"]): R => ({
  ...from,
  id: "b",
  name: "Кімната 2",
  points,
});

describe("одна стіна в готовій кімнаті", () => {
  it("ділить кімнату на дві зі стіною 12 см", () => {
    const { layout: l } = splitRoom(layout(), { x: 200, y: -6 }, { x: 200, y: 406 }, make);
    expect(l).not.toBeNull();
    const [kept, made] = l!.rooms;
    expect(kept.id).toBe("a"); // більша частина лишається тією ж кімнатою
    expect(made.id).toBe("b");
    expect(roomArea(kept) + roomArea(made)).toBeCloseTo(((600 - 12) * 400) / 10_000);
    expect(Math.min(...kept.points.map((p) => p.x))).toBe(206);
    expect(Math.max(...made.points.map((p) => p.x))).toBe(194);
    expect(roomsProblem(l!.rooms)).toBeNull();
  });

  it("переносить двері на стіну своєї частини", () => {
    const { layout: l } = splitRoom(layout([door]), { x: 200, y: 0 }, { x: 200, y: 400 }, make);
    const [d] = l!.openings;
    expect(d.roomId).toBe("a");
    const kept = l!.rooms[0];
    const e = kept.points[d.edge];
    const next = kept.points[(d.edge + 1) % kept.points.length];
    // Двері на південній стіні, як і були: x = 500.
    expect(e.y).toBe(400);
    expect(next.y).toBe(400);
    expect(e.x + (next.x - e.x) * (d.offset / Math.abs(next.x - e.x))).toBeCloseTo(500);
  });

  it("не проводить стіну крізь двері", () => {
    const through = { ...door, offset: 400 }; // x = 200
    const { error } = splitRoom(layout([through]), { x: 200, y: 0 }, { x: 200, y: 400 }, make);
    expect(error).toMatch(/Двері/);
  });

  it("пояснює, що не так", () => {
    expect(splitRoom(layout(), { x: 700, y: 0 }, { x: 700, y: 400 }, make).error).toMatch(/всередині/);
    expect(splitRoom(layout(), { x: 200, y: 100 }, { x: 200, y: 300 }, make).error).toMatch(/Доведіть/);
    expect(splitRoom(layout(), { x: 20, y: 0 }, { x: 20, y: 400 }, make).error).toMatch(/Після поділу/);
    expect(splitRoom(layout(), { x: 0, y: 0 }, { x: 10, y: 10 }, make).error).toMatch(/закоротка/);
  });
});
