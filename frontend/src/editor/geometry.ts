// Чиста геометрія сцени: без React і Three.js, щоб легко тестувати.
// Координати плану — у сантиметрах від лівого верхнього кута кімнати
// (x праворуч уздовж довжини, y вниз уздовж ширини). Поворот — у градусах
// за годинниковою стрілкою, якщо дивитися зверху.

export interface RoomDimensions {
  length: number; // м, вздовж осі X
  width: number; // м, вздовж осі Y плану (Z у 3D)
  height: number; // м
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
}

export const normalizeAngle = (deg: number) => {
  const a = Math.round((((deg % 360) + 360) % 360) * 10) / 10;
  return a === 360 ? 0 : a;
};

/** Половини габаритів об'єкта з урахуванням повороту (см). */
export function halfExtents(o: Pick<SceneObject, "width" | "depth" | "rotation">) {
  const a = (o.rotation * Math.PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  return {
    hx: (o.width * c + o.depth * s) / 2,
    hy: (o.width * s + o.depth * c) / 2,
  };
}

const clampAxis = (v: number, half: number, size: number) =>
  half * 2 >= size ? size / 2 : Math.min(Math.max(v, half), size - half);

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Повертає об'єкт у межі кімнати (альтернатива 3а, табл. 1.15). */
export function clampToRoom<T extends SceneObject>(o: T, room: RoomDimensions): T {
  const { hx, hy } = halfExtents(o);
  return {
    ...o,
    x: round1(clampAxis(o.x, hx, room.length * 100)),
    y: round1(clampAxis(o.y, hy, room.width * 100)),
  };
}

// --- План (см) <-> світ Three.js (м, центр кімнати в нулі) ---
export const toWorld = (x: number, y: number, room: RoomDimensions) =>
  [x / 100 - room.length / 2, y / 100 - room.width / 2] as const;

export const toPlan = (wx: number, wz: number, room: RoomDimensions) => ({
  x: (wx + room.length / 2) * 100,
  y: (wz + room.width / 2) * 100,
});

export const rotationToYaw = (deg: number) => (-deg * Math.PI) / 180;
export const yawToRotation = (yaw: number) =>
  normalizeAngle((-yaw * 180) / Math.PI);

// --- Двері й вікна ---
export type Wall = "north" | "east" | "south" | "west";
export const WALLS: Wall[] = ["north", "east", "south", "west"];

export interface Opening {
  id: string;
  itemId: string;
  name: string;
  kind: "door" | "window";
  wall: Wall;
  /** Центр прорізу від лівого (північна/південна) чи верхнього кута, см. */
  offset: number;
  width: number; // см
  height: number; // см
  sill: number; // висота низу над підлогою, см
  flip: boolean; // петлі з іншого боку (лише двері)
}

export const isDoubleDoor = (widthCm: number) => widthCm > 110;

export const isHorizontal = (wall: Wall) => wall === "north" || wall === "south";

/** Довжина стіни, см. */
export const wallLength = (wall: Wall, room: RoomDimensions) =>
  (isHorizontal(wall) ? room.length : room.width) * 100;

/** Чи поміщається проріз у стіну за розмірами (без сусідів). */
export const openingFits = (o: Opening, room: RoomDimensions) =>
  o.width <= wallLength(o.wall, room) + 0.05 &&
  o.sill + o.height <= room.height * 100 + 0.05;

export const openingsOverlap = (a: Opening, b: Opening) =>
  a.wall === b.wall &&
  Math.abs(a.offset - b.offset) < (a.width + b.width) / 2 - 0.1;

/**
 * Найближче вільне місце на тій самій стіні. null — місця немає.
 * Прорізи ніколи не перетинаються, тому їхні площі можна просто додавати.
 */
export function placeOpening(
  o: Opening,
  others: Opening[],
  room: RoomDimensions,
): Opening | null {
  if (!openingFits(o, room)) return null;
  const len = wallLength(o.wall, room);
  const near = others.filter((x) => x.id !== o.id && x.wall === o.wall);
  const candidates = [
    o.offset,
    ...near.flatMap((x) => {
      const gap = (x.width + o.width) / 2;
      return [x.offset - gap, x.offset + gap];
    }),
  ]
    .map((offset) => clampAxis(offset, o.width / 2, len))
    .sort((a, b) => Math.abs(a - o.offset) - Math.abs(b - o.offset));
  for (const offset of candidates) {
    const next = { ...o, offset: round1(offset) };
    if (!near.some((x) => openingsOverlap(next, x))) return next;
  }
  return null;
}

/** Найближча до точки плану стіна й місце на ній. */
export function nearestWall(x: number, y: number, room: RoomDimensions) {
  const L = room.length * 100;
  const W = room.width * 100;
  const d: Record<Wall, number> = {
    north: Math.abs(y),
    south: Math.abs(W - y),
    west: Math.abs(x),
    east: Math.abs(L - x),
  };
  const wall = WALLS.reduce((a, b) => (d[b] < d[a] ? b : a));
  return { wall, offset: isHorizontal(wall) ? x : y };
}

/** Точка на внутрішній грані стіни (см) та поворот: локальна +Y — у кімнату. */
export function wallAnchor(wall: Wall, offset: number, room: RoomDimensions) {
  const L = room.length * 100;
  const W = room.width * 100;
  switch (wall) {
    case "north":
      return { x: offset, y: 0, rotation: 0 };
    case "south":
      return { x: offset, y: W, rotation: 180 };
    case "west":
      return { x: 0, y: offset, rotation: 270 };
    case "east":
      return { x: L, y: offset, rotation: 90 };
  }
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

export function objectFits(o: SceneObject, room: RoomDimensions) {
  const { hx, hy } = halfExtents(o);
  const eps = 0.05;
  return (
    hx * 2 <= room.length * 100 + eps &&
    hy * 2 <= room.width * 100 + eps &&
    o.height <= room.height * 100 + eps
  );
}

export function findFreeSpot<T extends SceneObject>(
  o: T,
  objects: SceneObject[],
  room: RoomDimensions,
): T {
  const L = room.length * 100;
  const W = room.width * 100;
  const blockers = isFlat(o) ? [] : objects.filter((b) => !isFlat(b));
  const points: [number, number][] = [];
  for (let x = 0; x <= L; x += 25)
    for (let y = 0; y <= W; y += 25) points.push([x, y]);
  const dist = ([x, y]: [number, number]) => Math.hypot(x - L / 2, y - W / 2);
  points.sort((a, b) => dist(a) - dist(b));
  for (const [x, y] of points) {
    const next = clampToRoom({ ...o, x, y }, room);
    if (!blockers.some((b) => boxesOverlap(next, b))) return next;
  }
  return clampToRoom({ ...o, x: L / 2, y: W / 2 }, room);
}

// --- Прилипання ---
export const GRID_CM = 10;
export const WALL_SNAP_CM = 15;
export const ANGLE_SNAP = 15;

const toGrid = (v: number) => Math.round(v / GRID_CM) * GRID_CM;

/** Край, ближчий до стіни за WALL_SNAP_CM, стає впритул; інакше — до сітки. */
function snapAxis(v: number, half: number, size: number) {
  const start = Math.abs(v - half);
  const end = Math.abs(size - half - v);
  if (Math.min(start, end) <= WALL_SNAP_CM)
    return start <= end ? half : size - half;
  return toGrid(v);
}

export function snapPosition(o: SceneObject, room: RoomDimensions) {
  const { hx, hy } = halfExtents(o);
  return {
    x: snapAxis(o.x, hx, room.length * 100),
    y: snapAxis(o.y, hy, room.width * 100),
  };
}

export const snapOffset = (o: Opening, room: RoomDimensions) =>
  snapAxis(o.offset, o.width / 2, wallLength(o.wall, room));

export const snapAngle = (deg: number) =>
  normalizeAngle(Math.round(deg / ANGLE_SNAP) * ANGLE_SNAP);
