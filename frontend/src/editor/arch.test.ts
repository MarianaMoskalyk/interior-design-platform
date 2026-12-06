import { describe, expect, it } from "vitest";
import { archArea, archProfile, archRise, archShapeOf, archTop } from "./arch";

describe("арки", () => {
  it("розпізнає форму за моделлю", () => {
    expect(archShapeOf("arch-round")).toBe("round");
    expect(archShapeOf("arch-pointed")).toBe("pointed");
    expect(archShapeOf("arch-portal")).toBe("portal");
    expect(archShapeOf("opening-single")).toBe("flat");
  });

  it("кругла арка має півколо над прямокутником", () => {
    expect(archRise("round", 100, 230)).toBe(50);
    const top = archTop("round", 100, 230);
    expect(top(0)).toBeCloseTo(230);
    expect(top(50)).toBeCloseTo(180);
    // 100 × 180 + π·50²/2
    expect(archArea("round", 100, 230)).toBeCloseTo(100 * 180 + (Math.PI * 2500) / 2, -1);
  });

  it("стрілчаста арка вища за круглу й гостра у вершині", () => {
    const rise = archRise("pointed", 100, 240);
    expect(rise).toBe(75);
    const top = archTop("pointed", 100, 240);
    expect(top(0)).toBeCloseTo(240);
    expect(top(50)).toBeCloseTo(165);
    expect(top(-20)).toBeCloseTo(top(20));
    const area = archArea("pointed", 100, 240);
    expect(area).toBeGreaterThan(100 * 165 + (Math.PI * 2500) / 2);
    expect(area).toBeLessThan(100 * 240);
  });

  it("низька арка не вища за половину отвору", () => {
    expect(archRise("round", 300, 200)).toBe(100);
  });

  it("портал і звичайний отвір — прямокутні", () => {
    expect(archArea("portal", 120, 220)).toBe(120 * 220);
    expect(archArea("flat", 90, 210)).toBe(90 * 210);
  });

  it("профіль іде від краю до краю", () => {
    const pts = archProfile("round", 100, 230, 4);
    expect(pts).toHaveLength(5);
    expect(pts[0].x).toBe(-50);
    expect(pts[4].x).toBe(50);
    expect(pts[2].y).toBeCloseTo(230);
  });
});
