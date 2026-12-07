import { describe, expect, it } from "vitest";
import { calibrate, placeUnderlay } from "./underlay";

describe("підкладка плану", () => {
  const u = placeUnderlay("f1", "data:image/jpeg;base64,AA==", { width: 2000, height: 1000 }, { x: 300, y: 200 });

  it("стає по центру плану й зберігає пропорції", () => {
    expect(u).toMatchObject({ floor: "f1", width: 1200, height: 600, x: -300, y: -100 });
  });

  it("масштаб за двома точками розтягує навколо першої", () => {
    // Відрізок 100 см на підкладці насправді 300 см.
    const a = { x: 0, y: 0 };
    const out = calibrate(u, a, { x: 100, y: 0 }, 300);
    expect(out.width).toBeCloseTo(3600);
    expect(out.height).toBeCloseTo(1800);
    expect(out.x).toBeCloseTo(-900);
    expect(out.y).toBeCloseTo(-300);
    // Точка a лишилася на місці: та сама частка підкладки.
    expect((a.x - out.x) / out.width).toBeCloseTo((a.x - u.x) / u.width);
  });

  it("нульовий відрізок чи довжина нічого не міняють", () => {
    expect(calibrate(u, { x: 5, y: 5 }, { x: 5, y: 5 }, 300)).toBe(u);
    expect(calibrate(u, { x: 0, y: 0 }, { x: 100, y: 0 }, 0)).toBe(u);
  });
});
