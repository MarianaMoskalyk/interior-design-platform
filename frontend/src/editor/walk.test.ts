import { describe, expect, it } from "vitest";
import { rectangle } from "./geometry";
import type { Opening, RoomShape } from "./geometry";
import { canStand, snapshotName, step, walkDelta } from "./walk";

const room = (id: string, x: number): RoomShape =>
  ({ id, points: rectangle(x, 0, 300, 300) }) as RoomShape;
// Дві кімнати через стіну 12 см; двері на східній стіні першої.
const rooms = [room("a", 0), room("b", 312)];
const door: Opening = {
  id: "d",
  itemId: "door",
  name: "Двері",
  kind: "door",
  roomId: "a",
  edge: 1,
  offset: 150,
  width: 90,
  height: 210,
  sill: 0,
  flip: false,
};

describe("прогулянка", () => {
  it("тримає на відстані від стін", () => {
    expect(canStand({ x: 150, y: 150 }, rooms, [])).toBe(true);
    expect(canStand({ x: 290, y: 150 }, rooms, [])).toBe(false);
    expect(canStand({ x: 306, y: 150 }, rooms, [])).toBe(false);
  });

  it("пропускає крізь двері, але не крізь вікно", () => {
    expect(canStand({ x: 306, y: 150 }, rooms, [door])).toBe(true);
    expect(canStand({ x: 306, y: 60 }, rooms, [door])).toBe(false);
    const window = { ...door, kind: "window" as const, sill: 90 };
    expect(canStand({ x: 306, y: 150 }, rooms, [window])).toBe(false);
  });

  it("проходить з кімнати в кімнату кроками", () => {
    let p = { x: 150, y: 150 };
    for (let i = 0; i < 40; i++) p = step(p, 10, 0, rooms, [door]);
    expect(p.x).toBeGreaterThan(400);
    let q = { x: 150, y: 150 };
    for (let i = 0; i < 40; i++) q = step(q, 10, 0, rooms, []);
    expect(q.x).toBeLessThan(290);
  });

  it("ковзає вздовж стіни", () => {
    const p = step({ x: 275, y: 100 }, 10, 10, rooms, []);
    expect(p).toEqual({ x: 275, y: 110 });
  });

  it("рахує напрям від повороту голови", () => {
    const ahead = walkDelta({ forward: 1, right: 0 }, 0, 10);
    expect(ahead.x).toBeCloseTo(0);
    expect(ahead.y).toBeCloseTo(-10);
    const right = walkDelta({ forward: 0, right: 1 }, 0, 10);
    expect(right.x).toBeCloseTo(10);
    const turned = walkDelta({ forward: 1, right: 0 }, Math.PI / 2, 10);
    expect(turned.x).toBeCloseTo(-10);
    const diag = walkDelta({ forward: 1, right: 1 }, 0, 10);
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(10);
  });

  it("дає безпечне ім'я знімку", () => {
    expect(snapshotName('Кухня: "нова"')).toBe("Кухня нова — 3D.png");
    expect(snapshotName("  ")).toBe("RoomPlan — 3D.png");
  });
});
