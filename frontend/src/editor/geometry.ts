// Чиста геометрія сцени: без React і Three.js, щоб легко тестувати.
// Координати плану — у сантиметрах (x праворуч, y вниз), спільні для всіх
// кімнат. Поворот — у градусах за годинниковою стрілкою, якщо дивитися зверху.
import {
  boundsOf,
  contains,
  distanceTo,
  edgeOf,
  edgesOf,
  gapToEdge,
  innerPoint,
  nearestOnWalls,
  round1,
  shapeInside,
  signedArea,
} from "./polygon";
import type { Point, Vec } from "./polygon";

export type { Point };

/** Кімната; стіна номер i йде від кута i до наступного. */
export interface RoomShape {
  id: string;
  name: string;
  points: Point[];
  height: number; // м
  /** Поверх; без нього — перший. */
  floor?: string;
}

export interface SceneObject {
  id: string;
  itemId: string;
  name: string;
  x: number; // центр, см
  y: number; // центр, см
  rotation: number; // [0, 360)
  width: number; // см
  depth: number; // см
  height: number; // см
  /** Висота низу над підлогою, см; є лише в настінних (картина, штори). */
  elevation?: number;
  /** Поверх; без нього — перший. */
  floor?: string;
}

/** Низ і верх об'єкта над підлогою, см. */
export const verticalRange = (o: Pick<SceneObject, "height" | "elevation">) => {
  const bottom = o.elevation ?? 0;
  return { bottom, top: bottom + o.height };
};

/** Прямокутник із кутом у (x, y), см. */
export const rectangle = (
  x: number,
  y: number,
  w: number,
  h: number,
): Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

/** Площа підлоги, м². */
export const roomArea = (room: Pick<RoomShape, "points">) =>
  signedArea(room.points) / 10_000;

export const normalizeAngle = (deg: number) => {
  const a = Math.round((((deg % 360) + 360) % 360) * 10) / 10;
  return a === 360 ? 0 : a;
};

/** Половини габаритів об'єкта з урахуванням повороту (см). */
export function halfExtents(
  o: Pick<SceneObject, "width" | "depth" | "rotation">,
) {
  const a = (o.rotation * Math.PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  return {
    hx: (o.width * c + o.depth * s) / 2,
    hy: (o.width * s + o.depth * c) / 2,
  };
}

export function transform(
  points: Vec[],
  x: number,
  y: number,
  deg: number,
): Vec[] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return points.map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
}

/** Чотири кути об'єкта на плані. */
export const footprint = (o: SceneObject) => {
  const w = o.width / 2;
  const d = o.depth / 2;
  return transform(
    [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ],
    o.x,
    o.y,
    o.rotation,
  );
};

// --- Об'єкти в кімнатах ---

export const roomAt = <R extends RoomShape>(rooms: R[], p: Point) =>
  rooms.find((r) => contains(r.points, p));

/** Кімната, у якій стоїть точка, або найближча до неї. */
export const ownerRoom = <R extends RoomShape>(rooms: R[], p: Point): R =>
  roomAt(rooms, p) ??
  rooms.reduce((a, b) =>
    distanceTo(b.points, p) < distanceTo(a.points, p) ? b : a,
  );

/** Відсуває об'єкт від стін (альтернатива 3а, табл. 1.15). null — не поміщається. */
export function settle<T extends SceneObject>(o: T, points: Point[]): T | null {
  let { x, y } = o;
  if (!contains(points, o)) ({ x, y } = nearestOnWalls(points, o).point);
  const edges = edgesOf(points);
  for (let i = 0; i < 12; i++) {
    let moved = false;
    for (const e of edges) {
      const gap = gapToEdge(e, footprint({ ...o, x, y }));
      if (!gap || gap.min > -0.01 || gap.max <= 0.01) continue;
      x -= e.nx * gap.min;
      y -= e.ny * gap.min;
      moved = true;
    }
    if (!moved) break;
  }
  const next = { ...o, x: round1(x), y: round1(y) };
  return contains(points, next) && shapeInside(points, footprint(next))
    ? next
    : null;
}

/** Точки кімнати за сіткою, від найближчих до center. */
function gridPoints(points: Point[], center: Point) {
  const b = boundsOf(points);
  const list: Point[] = [];
  for (let x = b.minX; x <= b.maxX; x += 25)
    for (let y = b.minY; y <= b.maxY; y += 25)
      if (contains(points, { x, y })) list.push({ x, y });
  const d = (p: Point) => Math.hypot(p.x - center.x, p.y - center.y);
  return list.sort((p, q) => d(p) - d(q));
}

/** Найближче місце в кімнаті, де об'єкт поміщається. */
export function nearestSpot<T extends SceneObject>(
  o: T,
  points: Point[],
): T | null {
  const here = settle(o, points);
  if (here) return here.x === o.x && here.y === o.y ? o : here;
  const b = boundsOf(points);
  if (Math.max(o.width, o.depth) > Math.hypot(b.width, b.height)) return null;
  for (const p of gridPoints(points, o)) {
    const next = settle({ ...o, ...p }, points);
    if (next) return next;
  }
  return null;
}

export const objectFits = (o: SceneObject, room: RoomShape) =>
  o.height <= room.height * 100 + 0.05 && nearestSpot(o, room.points) !== null;

// --- План (см) <-> світ Three.js (м) ---
export const toWorld = (x: number, y: number) => [x / 100, y / 100] as const;
export const toPlan = (wx: number, wz: number) => ({
  x: wx * 100,
  y: wz * 100,
});

export const rotationToYaw = (deg: number) => (-deg * Math.PI) / 180;
export const yawToRotation = (yaw: number) =>
  normalizeAngle((-yaw * 180) / Math.PI);

// --- Двері й вікна ---
export interface WallPlace {
  roomId: string;
  /** Номер стіни кімнати. */
  edge: number;
  /** Відстань від початку стіни, см. */
  offset: number;
}

/** Двері, вікно або отвір без дверей (арка, прохід). */
export type OpeningKind = "door" | "window" | "opening";

export interface Opening extends WallPlace {
  id: string;
  itemId: string;
  name: string;
  kind: OpeningKind;
  width: number; // см
  height: number; // см
  sill: number; // висота низу над підлогою, см
  flip: boolean; // петлі з іншого боку (лише двері)
}

export const isDoubleDoor = (widthCm: number) => widthCm > 110;

const clampAxis = (v: number, half: number, size: number) =>
  half * 2 >= size ? size / 2 : Math.min(Math.max(v, half), size - half);

/** Стіна, на якій стоїть проріз. */
export function edgeAt(
  place: Pick<WallPlace, "roomId" | "edge">,
  rooms: RoomShape[],
) {
  const room = rooms.find((r) => r.id === place.roomId)!;
  return edgeOf(room.points, place.edge);
}

/** Точка на внутрішній грані стіни (см) та поворот: локальна +Y — у кімнату. */
export function wallAnchor(place: WallPlace, rooms: RoomShape[]) {
  const e = edgeAt(place, rooms);
  return {
    x: e.a.x + e.tx * place.offset,
    y: e.a.y + e.ty * place.offset,
    rotation: (Math.atan2(e.ty, e.tx) * 180) / Math.PI,
  };
}

const SHARED_WALL_CM = 20; // кімнати, ближчі за це, мають спільну стіну

/** Отвір у стіні: власний або пробитий із сусідньої кімнати. */
export interface Hole {
  opening: Opening;
  from: number; // см від початку стіни
  to: number;
}

export function holesIn(
  room: RoomShape,
  edge: number,
  openings: Opening[],
  rooms: RoomShape[],
): Hole[] {
  const e = edgeOf(room.points, edge);
  const holes: Hole[] = [];
  for (const opening of openings) {
    const half = opening.width / 2;
    let at = opening.offset;
    if (opening.roomId === room.id) {
      if (opening.edge !== edge) continue;
    } else {
      const other = rooms.find((r) => r.id === opening.roomId);
      // Стіна над чи під дверима — вже інший поверх.
      if (!other || other.floor !== room.floor) continue;
      const f = edgeOf(other.points, opening.edge);
      if (e.tx * f.tx + e.ty * f.ty > -0.9995) continue;
      const x = f.a.x + f.tx * opening.offset - e.a.x;
      const y = f.a.y + f.ty * opening.offset - e.a.y;
      const depth = x * e.nx + y * e.ny;
      if (depth > 0.5 || depth < -SHARED_WALL_CM) continue;
      at = x * e.tx + y * e.ty;
      if (at + half < 1 || at - half > e.length - 1) continue;
    }
    holes.push({
      opening,
      from: Math.max(0, at - half),
      to: Math.min(e.length, at + half),
    });
  }
  return holes.sort((a, b) => a.from - b.from);
}

/**
 * Найближче вільне місце на тій самій стіні. null — місця немає.
 * Прорізи ніколи не перетинаються, тому їхні площі можна просто додавати.
 */
export function placeOpening(
  o: Opening,
  others: Opening[],
  rooms: RoomShape[],
): Opening | null {
  const room = rooms.find((r) => r.id === o.roomId);
  if (!room || !room.points[o.edge]) return null;
  const len = edgeOf(room.points, o.edge).length;
  if (o.width > len + 0.05 || o.sill + o.height > room.height * 100 + 0.05)
    return null;
  const busy = holesIn(
    room,
    o.edge,
    others.filter((x) => x.id !== o.id),
    rooms,
  );
  const half = o.width / 2;
  const candidates = [
    o.offset,
    ...busy.flatMap((h) => [h.from - half, h.to + half]),
  ]
    .map((offset) => clampAxis(offset, half, len))
    .sort((a, b) => Math.abs(a - o.offset) - Math.abs(b - o.offset));
  for (const offset of candidates)
    if (
      !busy.some(
        (h) => offset + half > h.from + 0.1 && offset - half < h.to - 0.1,
      )
    )
      return { ...o, offset: round1(offset) };
  return null;
}

/** Найближча до точки плану стіна й місце на ній. */
export function nearestWall(p: Point, rooms: RoomShape[]): WallPlace {
  // Якщо точка в кімнаті, шукаємо лише її стіни.
  const inside = roomAt(rooms, p);
  let best: WallPlace | null = null;
  let min = Infinity;
  for (const room of inside ? [inside] : rooms) {
    const { edge, point, distance } = nearestOnWalls(room.points, p);
    if (best && distance >= min) continue;
    const { a } = edgeOf(room.points, edge);
    const offset = Math.hypot(point.x - a.x, point.y - a.y);
    best = { roomId: room.id, edge, offset };
    min = distance;
  }
  return best!;
}

/**
 * Вішає об'єкт на найближчу до точки стіну: спиною до стіни, передом
 * у кімнату. null — стіна коротша за об'єкт.
 */
export function mountOnWall<T extends SceneObject>(
  o: T,
  at: Point,
  rooms: RoomShape[],
): T | null {
  const place = nearestWall(at, rooms);
  const room = rooms.find((r) => r.id === place.roomId)!;
  const e = edgeOf(room.points, place.edge);
  if (o.width > e.length + 0.05) return null;
  const half = o.width / 2;
  const offset = Math.min(Math.max(place.offset, half), e.length - half);
  // Нормаль стіни дивиться в кімнату, туди ж має дивитися перед (+Z моделі).
  const d = o.depth / 2;
  return {
    ...o,
    x: round1(e.a.x + e.tx * offset + e.nx * d),
    y: round1(e.a.y + e.ty * offset + e.ny * d),
    rotation: normalizeAngle((Math.atan2(-e.nx, e.ny) * 180) / Math.PI),
  };
}

// --- Вільне місце для нового об'єкта ---
export const isFlat = (o: { height: number }) => o.height <= 5; // килими

export function boxesOverlap(a: SceneObject, b: SceneObject) {
  const A = halfExtents(a);
  const B = halfExtents(b);
  return (
    Math.abs(a.x - b.x) < A.hx + B.hx - 0.1 &&
    Math.abs(a.y - b.y) < A.hy + B.hy - 0.1
  );
}

export function findFreeSpot<T extends SceneObject>(
  o: T,
  objects: SceneObject[],
  room: RoomShape,
): T | null {
  const blockers = isFlat(o) ? [] : objects.filter((b) => !isFlat(b));
  const center = innerPoint(room.points);
  for (const p of [center, ...gridPoints(room.points, center)]) {
    const next = settle({ ...o, ...p }, room.points);
    if (next && !blockers.some((b) => boxesOverlap(next, b))) return next;
  }
  return nearestSpot({ ...o, ...center }, room.points);
}

// --- Прилипання ---
export const GRID_CM = 10;
export const WALL_SNAP_CM = 15;
export const ANGLE_SNAP = 15;

export const toGrid = (v: number) => Math.round(v / GRID_CM) * GRID_CM;

/** Край, ближчий до стіни за WALL_SNAP_CM, стає впритул; інакше — до сітки. */
export function snapPosition(o: SceneObject, points: Point[]) {
  let { x, y } = o;
  let lockX = false;
  let lockY = false;
  const edges = edgesOf(points)
    .map((e) => ({ e, gap: gapToEdge(e, footprint(o)) }))
    .filter(({ gap }) => gap && gap.max > 0)
    .sort((a, b) => Math.abs(a.gap!.min) - Math.abs(b.gap!.min));
  for (const { e } of edges) {
    const gap = gapToEdge(e, footprint({ ...o, x, y }));
    if (!gap || Math.abs(gap.min) > WALL_SNAP_CM) continue;
    const alongY = Math.abs(e.nx) > 0.999;
    const alongX = Math.abs(e.ny) > 0.999;
    if (alongY ? lockX : alongX ? lockY : lockX || lockY) continue;
    x -= e.nx * gap.min;
    y -= e.ny * gap.min;
    lockX ||= !alongX;
    lockY ||= !alongY;
  }
  return { x: lockX ? x : toGrid(x), y: lockY ? y : toGrid(y) };
}

export function snapOffset(o: Opening, rooms: RoomShape[]) {
  const { length } = edgeAt(o, rooms);
  const half = o.width / 2;
  const start = Math.abs(o.offset - half);
  const end = Math.abs(length - half - o.offset);
  if (Math.min(start, end) <= WALL_SNAP_CM)
    return start <= end ? half : length - half;
  return toGrid(o.offset);
}

export const snapAngle = (deg: number) =>
  normalizeAngle(Math.round(deg / ANGLE_SNAP) * ANGLE_SNAP);
