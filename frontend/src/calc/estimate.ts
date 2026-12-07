// Розрахунок площ, кількості матеріалів і вартості.
// Модуль не залежить від React, Three.js та сховища.
import { perimeter, signedArea } from "../editor/polygon";
import type { Point } from "../editor/polygon";

export const RESERVE = 0.1; // технологічний запас 10 %

/** Оздоблення видно в 3D; ґрунтовка й шпаклівка — підготовка під нього. */
/** tile — плитка на частині стін: фартух на кухні, стіни у ванній. */
export type FinishSurface = "floor" | "wall" | "tile" | "ceiling" | "baseboard";
export type PrepSurface = "primer" | "putty";
export type Surface = FinishSurface | PrepSurface;
export const FINISHES: FinishSurface[] = ["wall", "tile", "ceiling", "floor", "baseboard"];
export const PREPS: PrepSurface[] = ["primer", "putty"];
export const SURFACES: Surface[] = [...PREPS, ...FINISHES];
export const isPrep = (s: Surface): s is PrepSurface =>
  s === "primer" || s === "putty";

export const MAX_COATS = 4;

/** Новий ремонт: перед оздобленням стіни й стелю ґрунтують і шпаклюють. */
export type Renovation = "refresh" | "new";

/**
 * Яку частину поверхні обробляють. walls — номери стін (лише для стін),
 * area — власна площа, м². Обидва null — уся поверхня.
 */
export interface SurfaceWork {
  coats: number;
  walls: number[] | null;
  area: number | null;
  /** Смуга по висоті від підлоги, см; лише для плитки на стінах. */
  band?: Band;
}

/** Від якої до якої висоти над підлогою кладуть плитку, см. */
export interface Band {
  from: number;
  to: number;
}

/** Типова смуга плитки: від підлоги до 1,5 м. */
export const TILE_BAND: Band = { from: 0, to: 150 };

export const FULL_WORK: SurfaceWork = { coats: 1, walls: null, area: null };

/** Ґрунтують двічі (до й після шпаклівки), шпаклюють стартовим і фінішним шаром. */
export const DEFAULT_COATS: Record<Surface, number> = {
  floor: 1,
  wall: 1,
  tile: 1,
  ceiling: 1,
  baseboard: 1,
  primer: 2,
  putty: 2,
};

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
  /** На якій стіні; без неї проріз рахується лише для всіх стін разом. */
  edge?: number;
}

export interface MaterialPrice {
  /** Скільки м² покриває одна одиниця; у плінтуса — метрів. */
  coverage: number;
  /** Ціна одиниці, грн; null — не задано. */
  price: number | null;
}

export interface SurfaceEstimate {
  /** Чи входить у кошторис: підготовку рахуємо лише для нового ремонту. */
  included: boolean;
  /** Площа одного шару, м²; у плінтуса — довжина, м. */
  area: number;
  coats: number;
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

/** Площа вибраних стін: довжина × висота мінус прорізи саме в них. */
export function chosenWallsArea(
  room: RoomSize,
  openings: OpeningSize[],
  walls: number[],
) {
  assertPositive("Висота", room.height);
  const n = room.points.length;
  const chosen = [...new Set(walls)].filter((w) => w >= 0 && w < n);
  const gross = chosen.reduce((sum, w) => {
    const a = room.points[w];
    const b = room.points[(w + 1) % n];
    return sum + (Math.hypot(b.x - a.x, b.y - a.y) / 100) * room.height;
  }, 0);
  const holes = openingsArea(
    openings.filter((o) => o.edge !== undefined && chosen.includes(o.edge)),
  );
  return Math.max(0, clean(gross - holes));
}

/**
 * Площа смуги на стінах, м²: довжина стін × висота смуги мінус та частина
 * прорізів, що потрапляє в смугу. walls null — усі стіни.
 */
export function bandArea(
  room: RoomSize,
  openings: OpeningSize[],
  walls: number[] | null,
  band: Band,
) {
  assertPositive("Висота", room.height);
  const n = room.points.length;
  const top = Math.min(band.to, room.height * 100);
  const bottom = Math.max(0, band.from);
  if (top <= bottom) return 0;
  const chosen = walls === null
    ? room.points.map((_, i) => i)
    : [...new Set(walls)].filter((w) => w >= 0 && w < n);
  const gross = chosen.reduce((sum, w) => {
    const a = room.points[w];
    const b = room.points[(w + 1) % n];
    return sum + Math.hypot(b.x - a.x, b.y - a.y) * (top - bottom);
  }, 0);
  const holes = openings
    .filter((o) => walls === null || (o.edge !== undefined && chosen.includes(o.edge)))
    .reduce((sum, o) => {
      const sill = o.sill ?? 0;
      const overlap = Math.min(top, sill + o.height) - Math.max(bottom, sill);
      return sum + o.width * Math.max(0, overlap);
    }, 0);
  return Math.max(0, clean((gross - holes) / 10_000));
}

/** Площа одного шару з урахуванням вибраної ділянки. */
function workArea(full: number, work: SurfaceWork, walls?: () => number) {
  if (work.area !== null) {
    assertPositive("Площа ділянки", work.area);
    return work.area;
  }
  return work.walls !== null && walls ? walls() : full;
}

/**
 * Кількість цілих одиниць: площа із запасом × шари / покриття,
 * округлено вгору.
 */
export function materialQuantity(area: number, coverage: number, coats = 1) {
  assertPositive("Покриття одиниці", coverage);
  if (!Number.isInteger(coats) || coats < 1 || coats > MAX_COATS)
    throw new RangeError(`Шарів: від 1 до ${MAX_COATS}`);
  return Math.ceil(clean((area * (1 + RESERVE) * coats) / coverage));
}

export function estimateSurface(
  area: number,
  material: MaterialPrice | null,
  coats = 1,
): SurfaceEstimate {
  const quantity = material && materialQuantity(area, material.coverage, coats);
  const price = material?.price ?? null;
  if (price !== null && (!Number.isFinite(price) || price < 0))
    throw new RangeError("Ціна: потрібне невід'ємне число");
  return {
    included: true,
    coats,
    area: round2(area),
    reserve: round2(area * RESERVE),
    areaWithReserve: round2(area * (1 + RESERVE)),
    quantity,
    cost: quantity === null || price === null ? null : round2(quantity * price),
  };
}

export interface RoomWork {
  renovation: Renovation;
  surfaces: Partial<Record<Surface, SurfaceWork>>;
}

const skipped = (coats: number): SurfaceEstimate => ({
  included: false,
  area: 0,
  coats,
  reserve: 0,
  areaWithReserve: 0,
  quantity: null,
  cost: null,
});

export function estimateRoom(
  room: RoomSize,
  openings: OpeningSize[],
  materials: Partial<Record<Surface, MaterialPrice | null>>,
  work: RoomWork = { renovation: "refresh", surfaces: {} },
): Estimate {
  const of = (s: Surface) => work.surfaces[s] ?? FULL_WORK;
  const floor = floorArea(room);
  const wall = workArea(wallsArea(room, openings), of("wall"), () =>
    chosenWallsArea(room, openings, of("wall").walls ?? []),
  );
  // Плитку рахуємо, лише коли її вибрали; фарби тоді треба менше.
  const tileWork = of("tile");
  const band = tileWork.band ?? TILE_BAND;
  const tile = materials.tile
    ? workArea(bandArea(room, openings, null, band), tileWork, () =>
        bandArea(room, openings, tileWork.walls, band),
      )
    : 0;
  const wallWork = of("wall");
  const painted =
    tile && wallWork.area === null && tileWork.area === null
      ? clean(
          Math.max(
            0,
            wall -
              bandArea(
                room,
                openings,
                wallWork.walls === null
                  ? tileWork.walls
                  : (tileWork.walls ?? room.points.map((_, i) => i)).filter((w) =>
                      wallWork.walls!.includes(w),
                    ),
                band,
              ),
          ),
        )
      : wall;
  const ceiling = workArea(floor, of("ceiling"));
  const surface = (s: Surface, area: number) =>
    estimateSurface(area, materials[s] ?? null, of(s).coats);
  // Ґрунтують і шпаклюють ті самі ділянки стін і стелі, що й оздоблюють.
  const prep = (s: PrepSurface) =>
    work.renovation === "new"
      ? surface(s, clean(wall + ceiling))
      : skipped(of(s).coats);
  const surfaces: Record<Surface, SurfaceEstimate> = {
    primer: prep("primer"),
    putty: prep("putty"),
    floor: surface("floor", workArea(floor, of("floor"))),
    ceiling: surface("ceiling", ceiling),
    wall: surface("wall", painted),
    tile: tile ? surface("tile", tile) : skipped(tileWork.coats),
    baseboard: estimateSurface(
      baseboardLength(room, openings),
      materials.baseboard ?? null,
    ),
  };
  const list = SURFACES.map((s) => surfaces[s]).filter((s) => s.included);
  return {
    openingsArea: round2(openingsArea(openings)),
    surfaces,
    total: round2(list.reduce((sum, s) => sum + (s.cost ?? 0), 0)),
    hasUnknownCost: list.some((s) => s.quantity !== null && s.cost === null),
  };
}
