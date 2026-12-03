import { describe, expect, it } from "vitest";
import {
  clampToRoom,
  findFreeSpot,
  halfExtents,
  nearestWall,
  openingsOverlap,
  placeOpening,
  rotationToYaw,
  yawToRotation,
} from "./geometry";
import type { Opening, SceneObject } from "./geometry";

const room = { length: 6, width: 4.5, height: 2.7 };
const obj = (patch: Partial<SceneObject> = {}): SceneObject => ({
  id: "a", itemId: "sofa", name: "Диван", x: 300, y: 200, rotation: 0,
  width: 180, depth: 90, height: 80, ...patch,
});
const opening = (patch: Partial<Opening> = {}): Opening => ({
  id: "d", itemId: "door-single", name: "Двері", kind: "door", wall: "north",
  offset: 300, width: 90, height: 210, sill: 0, flip: false, ...patch,
});

describe("об'єкти", () => {
  it("не виходять за межі кімнати", () => {
    expect(clampToRoom(obj({ x: -50, y: 9999 }), room)).toMatchObject({ x: 90, y: 405 });
  });
  it("поворот на 90° міняє габарити місцями", () => {
    const { hx, hy } = halfExtents(obj({ rotation: 90 }));
    expect(hx).toBeCloseTo(45);
    expect(hy).toBeCloseTo(90);
  });
  it("кут зберігається після переведення в 3D і назад", () => {
    for (const a of [0, 45, 90, 180, 270, 359])
      expect(yawToRotation(rotationToYaw(a))).toBe(a);
  });
  it("новий об'єкт стає на вільне місце", () => {
    const placed = findFreeSpot(obj({ id: "b" }), [obj({ y: 225 })], room);
    expect(placed.y).not.toBe(225);
  });
});

describe("двері й вікна", () => {
  it("тримаються в межах стіни", () => {
    expect(placeOpening(opening({ offset: -100 }), [], room)?.offset).toBe(45);
  });
  it("стають поруч, а не одне на одне", () => {
    const first = opening({ id: "x" });
    const placed = placeOpening(opening({ offset: 310 }), [first], room)!;
    expect(openingsOverlap(placed, first)).toBe(false);
    expect(placed.offset).toBe(390);
  });
  it("зайві за розміром відхиляються", () => {
    expect(placeOpening(opening({ width: 700 }), [], room)).toBeNull();
    expect(placeOpening(opening({ sill: 100 }), [], room)).toBeNull();
  });
  it("заповнена стіна відхиляє новий проріз", () => {
    const full = opening({ id: "x", width: 560 });
    expect(placeOpening(opening(), [full], room)).toBeNull();
  });
  it("знаходить найближчу стіну", () => {
    expect(nearestWall(590, 200, room)).toEqual({ wall: "east", offset: 200 });
  });
});
