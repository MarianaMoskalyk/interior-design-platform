import { describe, expect, it } from "vitest";
import { rectangle } from "../editor/geometry";
import { roofArea, ridgeHeight } from "./roof";

// Кімната 6 × 4 м; разом зі стінами 12 см — 6,24 × 4,24 м.
const rooms = [{ points: rectangle(0, 0, 600, 400) }];

describe("дах", () => {
  it("плаский: прямокутник зі стінами й звисом", () => {
    expect(roofArea({ kind: "flat", pitch: 30, overhang: 0 }, rooms)).toBeCloseTo(6.24 * 4.24);
    expect(roofArea({ kind: "flat", pitch: 30, overhang: 50 }, rooms)).toBeCloseTo(7.24 * 5.24);
  });

  it("двосхилий: площа ділиться на косинус кута", () => {
    const flat = 7.04 * 5.04;
    expect(roofArea({ kind: "gable", pitch: 60, overhang: 40 }, rooms)).toBeCloseTo(flat * 2);
    expect(roofArea({ kind: "gable", pitch: 30, overhang: 40 }, rooms)).toBeCloseTo(
      flat / Math.cos(Math.PI / 6),
    );
  });

  it("гребінь — уздовж довшого боку, висота від половини ширини", () => {
    expect(ridgeHeight({ kind: "gable", pitch: 45, overhang: 40 }, rooms)).toBeCloseTo(2.12);
    expect(ridgeHeight({ kind: "flat", pitch: 45, overhang: 40 }, rooms)).toBe(0);
  });

  it("без кімнат площі немає", () => {
    expect(roofArea({ kind: "flat", pitch: 30, overhang: 40 }, [])).toBe(0);
  });
});
