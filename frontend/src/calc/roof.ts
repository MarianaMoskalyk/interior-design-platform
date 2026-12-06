// Дах будинку: форма й площа покрівлі.
// Дах накриває прямокутник навколо верхнього поверху разом зі стінами,
// а звис виходить за стіни з усіх боків. Модуль не залежить від React.
import { boundsOf, outline } from "../editor/polygon";
import type { Point } from "../editor/polygon";

export type RoofKind = "flat" | "gable";

export interface RoofShape {
  kind: RoofKind;
  /** Кут схилу двосхилого даху, градуси. */
  pitch: number;
  /** Звис за стіни, см. */
  overhang: number;
}

export const PITCH = { min: 10, max: 50, initial: 30 };
export const OVERHANG = { min: 0, max: 100, initial: 40 };
/** Товщина стін, см: дах лягає на їхній зовнішній край. */
const WALL_CM = 12;

/** Прямокутник під дахом без звису, см; гребінь іде вздовж довшого боку. */
export function roofBase(rooms: { points: Point[] }[]) {
  const b = boundsOf(rooms.flatMap((r) => outline(r.points, WALL_CM)));
  return {
    minX: b.minX,
    maxX: b.maxX,
    minY: b.minY,
    maxY: b.maxY,
    /** Гребінь паралельний осі x. */
    alongX: b.width >= b.height,
  };
}

const clean = (n: number) => Number(n.toPrecision(12));

/**
 * Площа покрівлі, м². Плаский: (L + 2o)(W + 2o).
 * Двосхилий: два схили, кожен шириною (W/2 + o) / cos α, тобто
 * (L + 2o)(W + 2o) / cos α.
 */
export function roofArea(roof: RoofShape, rooms: { points: Point[] }[]) {
  if (!rooms.length) return 0;
  const b = roofBase(rooms);
  const o = roof.overhang / 100;
  const L = (b.alongX ? b.maxX - b.minX : b.maxY - b.minY) / 100 + 2 * o;
  const W = (b.alongX ? b.maxY - b.minY : b.maxX - b.minX) / 100 + 2 * o;
  const slope = roof.kind === "gable" ? Math.cos((roof.pitch * Math.PI) / 180) : 1;
  return clean((L * W) / slope);
}

/** Висота гребеня над верхом стін, м. */
export function ridgeHeight(roof: RoofShape, rooms: { points: Point[] }[]) {
  if (roof.kind === "flat" || !rooms.length) return 0;
  const b = roofBase(rooms);
  const half = (b.alongX ? b.maxY - b.minY : b.maxX - b.minX) / 200;
  return clean(half * Math.tan((roof.pitch * Math.PI) / 180));
}
