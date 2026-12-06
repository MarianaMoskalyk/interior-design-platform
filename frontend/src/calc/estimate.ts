// Розрахунок площ, кількості матеріалів і вартості.
// Модуль не залежить від React, Three.js та сховища.
import { perimeter, signedArea } from "../editor/polygon";
import type { Point } from "../editor/polygon";

export const RESERVE = 0.1; // технологічний запас 10 %

export type Surface = "floor" | "wall" | "ceiling" | "baseboard";
export const SURFACES: Surface[] = ["wall", "ceiling", "floor", "baseboard"];

/** Прорізи, нижчі за це над підлогою, переривають плінтус, см. */
export const BASEBOARD_CM = 10;

/** Кути кімнати в сантиметрах, висота — у метрах. */
export interface RoomSize {
  points: Point[];
  height: number;
}

/** Розміри прорізу в сантиметрах. */
export interface OpeningSize {
  width: number;
  height: number;
  /** Висота низу над підлогою; без неї — 0. */
  sill?: number;
}

export interface MaterialPrice {
  /** Скільки м² покриває одна одиниця; у плінтуса — метрів. */
  coverage: number;
  /** Ціна одиниці, грн; null — не задано. */
  price: number | null;
}

export interface SurfaceEstimate {
  /** Площа, м²; у плінтуса — довжина, м. */
  area: number;
  reserve: number;
  areaWithReserve: number;
  /** null — матеріал не призначено. */
  quantity: number | null;
  /** null — немає матеріалу або його ціни. */
  cost: number | null;
}

export interface Estimate {
  openingsArea: number;
  surfaces: Record<Surface, SurfaceEstimate>;
  total: number;
  /** Є матеріал без ціни: підсумок неповний. */
  hasUnknownCost: boolean;
}

// Прибирає похибку двійкових дробів (20 * 1.1 = 22.000000000000004).
const clean = (n: number) => Number(n.toPrecision(12));

export const round2 = (n: number) => Math.round(clean(n * 100)) / 100;

function assertPositive(name: string, n: number) {
  if (!Number.isFinite(n) || n <= 0)
    throw new RangeError(`${name}: потрібне додатне число`);
}

/** Площа багатокутника за координатами кутів, м². */
export function floorArea(room: RoomSize) {
  const area = signedArea(room.points) / 10_000;
  assertPositive("Площа", area);
  return clean(area);
}

export function openingsArea(openings: OpeningSize[]) {
  return clean(
    openings.reduce((sum, o) => {
      assertPositive("Ширина прорізу", o.width);
      assertPositive("Висота прорізу", o.height);
      return sum + (o.width * o.height) / 10_000;
    }, 0),
  );
}

export function wallsArea(room: RoomSize, openings: OpeningSize[]) {
  const around = perimeter(room.points) / 100;
  assertPositive("Периметр", around);
  assertPositive("Висота", room.height);
  const gross = around * room.height;
  return Math.max(0, clean(gross - openingsArea(openings)));
}

/** Довжина плінтуса, м: периметр без дверей і отворів біля підлоги. */
export function baseboardLength(room: RoomSize, openings: OpeningSize[]) {
  const around = perimeter(room.points) / 100;
  assertPositive("Периметр", around);
  const gaps = openings
    .filter((o) => (o.sill ?? 0) < BASEBOARD_CM)
    .reduce((sum, o) => {
      assertPositive("Ширина прорізу", o.width);
      return sum + o.width / 100;
    }, 0);
  return Math.max(0, clean(around - gaps));
}

/** Кількість цілих одиниць: площа із запасом / покриття, округлено вгору. */
export function materialQuantity(area: number, coverage: number) {
  assertPositive("Покриття одиниці", coverage);
  return Math.ceil(clean((area * (1 + RESERVE)) / coverage));
}

export function estimateSurface(
  area: number,
  material: MaterialPrice | null,
): SurfaceEstimate {
  const quantity = material && materialQuantity(area, material.coverage);
  const price = material?.price ?? null;
  if (price !== null && (!Number.isFinite(price) || price < 0))
    throw new RangeError("Ціна: потрібне невід'ємне число");
  return {
    area: round2(area),
    reserve: round2(area * RESERVE),
    areaWithReserve: round2(area * (1 + RESERVE)),
    quantity,
    cost: quantity === null || price === null ? null : round2(quantity * price),
  };
}

export function estimateRoom(
  room: RoomSize,
  openings: OpeningSize[],
  materials: Record<Surface, MaterialPrice | null>,
): Estimate {
  const floor = floorArea(room);
  const surfaces = {
    floor: estimateSurface(floor, materials.floor),
    ceiling: estimateSurface(floor, materials.ceiling),
    wall: estimateSurface(wallsArea(room, openings), materials.wall),
    baseboard: estimateSurface(
      baseboardLength(room, openings),
      materials.baseboard,
    ),
  };
  const list = SURFACES.map((s) => surfaces[s]);
  return {
    openingsArea: round2(openingsArea(openings)),
    surfaces,
    total: round2(list.reduce((sum, s) => sum + (s.cost ?? 0), 0)),
    hasUnknownCost: list.some((s) => s.quantity !== null && s.cost === null),
  };
}
