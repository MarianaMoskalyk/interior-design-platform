import { describe, expect, it } from "vitest";
import { rectangle } from "../editor/geometry";
import { layoutTiles, wallStrip } from "./tileLayout";
import type { TileOptions } from "./tileLayout";

const opts = (over: Partial<TileOptions> = {}): TileOptions => ({
  width: 60, height: 60, joint: 0, pattern: "straight", start: "corner", perBox: 4, ...over,
});

describe("розкладка плитки", () => {
  it("кімната кратна плитці — лише цілі", () => {
    const l = layoutTiles(rectangle(0, 0, 300, 240), opts());
    expect([l.whole, l.cut]).toEqual([20, 0]);
    expect(l.buy).toBe(21); // + 5 % на бій
    expect(l.boxes).toBe(6);
    expect(l.area).toBe(7.2);
  });

  it("від кута підрізає край, від центру — обидва краї", () => {
    const corner = layoutTiles(rectangle(0, 0, 310, 240), opts());
    expect([corner.whole, corner.cut]).toEqual([20, 4]);
    const center = layoutTiles(rectangle(0, 0, 310, 240), opts({ start: "center" }));
    expect(center.cut).toBeGreaterThan(corner.cut);
    expect(center.whole + center.cut).toBeGreaterThanOrEqual(corner.whole + corner.cut);
  });

  it("шов зменшує кількість цілих у ряду", () => {
    const l = layoutTiles(rectangle(0, 0, 300, 60), opts({ joint: 3 }));
    expect([l.whole, l.cut]).toEqual([4, 1]);
  });

  it("діагональ і зсув дають більше підрізаних", () => {
    const room = rectangle(0, 0, 300, 240);
    expect(layoutTiles(room, opts({ pattern: "diagonal" })).cut).toBeGreaterThan(0);
    expect(layoutTiles(room, opts({ pattern: "offset" })).cut).toBeGreaterThan(0);
  });

  it("Г-подібна кімната й дірки", () => {
    const l = [{ x: 0, y: 0 }, { x: 240, y: 0 }, { x: 240, y: 120 }, { x: 120, y: 120 }, { x: 120, y: 240 }, { x: 0, y: 240 }];
    expect(layoutTiles(l, opts())).toMatchObject({ whole: 12, cut: 0 });
    const { shape, holes } = wallStrip(240, { from: 0, to: 120 }, [{ from: 60, to: 180, bottom: 0, top: 210 }]);
    expect(layoutTiles(shape, opts(), holes)).toMatchObject({ whole: 4, cut: 0, area: 1.44 });
  });

  it("перевіряє розміри", () => {
    expect(() => layoutTiles(rectangle(0, 0, 300, 300), opts({ width: 0 }))).toThrow(RangeError);
    expect(() => layoutTiles(rectangle(0, 0, 30000, 30000), opts({ width: 1, height: 1 }))).toThrow(/Забагато/);
  });
});
