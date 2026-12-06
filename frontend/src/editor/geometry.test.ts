import { describe, expect, it } from "vitest";
import {
  findFreeSpot,
  halfExtents,
  mountOnWall,
  nearestWall,
  placeOpening,
  rectangle,
  rotationToYaw,
  settle,
  yawToRotation,
} from "./geometry";
import type { Opening, SceneObject } from "./geometry";

const room = {
  id: "r",
  name: "Кімната",
  height: 2.7,
  points: rectangle(0, 0, 600, 450),
};
const rooms = [room];
const obj = (patch: Partial<SceneObject> = {}): SceneObject => ({
  id: "a", itemId: "sofa", name: "Диван", x: 300, y: 200, rotation: 0,
  width: 180, depth: 90, height: 80, ...patch,
});
const opening = (patch: Partial<Opening> = {}): Opening => ({
  id: "d", itemId: "door-single", name: "Двері", kind: "door", roomId: "r", edge: 0,
  offset: 300, width: 90, height: 210, sill: 0, flip: false, ...patch,
});

describe("об'єкти", () => {
  it("не виходять за межі кімнати", () => {
    expect(settle(obj({ x: -50, y: 9999 }), room.points)).toMatchObject({ x: 90, y: 405 });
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
    const placed = findFreeSpot(obj({ id: "b" }), [obj({ y: 225 })], room)!;
    expect(placed.y).not.toBe(225);
  });
});

describe("двері й вікна", () => {
  it("тримаються в межах стіни", () => {
    expect(placeOpening(opening({ offset: -100 }), [], rooms)?.offset).toBe(45);
  });
  it("стають поруч, а не одне на одне", () => {
    const first = opening({ id: "x" });
    const placed = placeOpening(opening({ offset: 310 }), [first], rooms)!;
    expect(placed.offset).toBe(390);
  });
  it("зайві за розміром відхиляються", () => {
    expect(placeOpening(opening({ width: 700 }), [], rooms)).toBeNull();
    expect(placeOpening(opening({ sill: 100 }), [], rooms)).toBeNull();
  });
  it("заповнена стіна відхиляє новий проріз", () => {
    const full = opening({ id: "x", width: 560 });
    expect(placeOpening(opening(), [full], rooms)).toBeNull();
  });
  it("знаходить найближчу стіну", () => {
    expect(nearestWall({ x: 590, y: 200 }, rooms)).toEqual({
      roomId: "r",
      edge: 1,
      offset: 200,
    });
  });
});

describe("настінні об'єкти", () => {
  const painting: SceneObject = {
    id: "p", itemId: "painting", name: "Картина", x: 0, y: 0, rotation: 45,
    width: 90, depth: 4, height: 60, elevation: 120,
  };
  it("спиною до стіни, передом у кімнату", () => {
    expect(mountOnWall(painting, { x: 300, y: 30 }, rooms)).toMatchObject({
      x: 300, y: 2, rotation: 0, elevation: 120,
    });
    expect(mountOnWall(painting, { x: 590, y: 100 }, rooms)).toMatchObject({
      x: 598, y: 100, rotation: 90,
    });
  });
  it("не виходить за край стіни", () => {
    expect(mountOnWall(painting, { x: 10, y: 5 }, rooms)).toMatchObject({
      x: 45, y: 2,
    });
  });
  it("не вміщається на коротшій стіні", () => {
    expect(mountOnWall({ ...painting, width: 700 }, { x: 300, y: 5 }, rooms)).toBeNull();
  });
});
