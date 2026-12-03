import {
  halfExtents,
  isDoubleDoor,
  isFlat,
  wallAnchor,
} from "./geometry";
import type { Opening, RoomDimensions, SceneObject } from "./geometry";
import { modelOf } from "../store/catalog";

// Пошук помилок планування. Чисті функції: без React і Three.js.

export interface Issue {
  id: string;
  severity: "error" | "warning";
  message: string;
  /** Елементи, яких це стосується; перший вибирається після кліку. */
  ids: string[];
}

type Point = readonly [number, number];

const TOUCH_CM = 1; // дотик і похибка округлення — не помилка
const WINDOW_GAP_CM = 30; // смуга перед вікном, яку не варто закривати

function transform(points: Point[], x: number, y: number, deg: number): Point[] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return points.map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
}

const rect = (x1: number, y1: number, x2: number, y2: number): Point[] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];

export const footprint = (o: SceneObject) =>
  transform(
    rect(-o.width / 2, -o.depth / 2, o.width / 2, o.depth / 2),
    o.x,
    o.y,
    o.rotation,
  );

/** Чи перетинаються опуклі багатокутники (теорема про розділювальну вісь). */
export function polygonsOverlap(a: Point[], b: Point[], tolerance = TOUCH_CM) {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1e-6) continue;
      const nx = (y2 - y1) / len;
      const ny = -(x2 - x1) / len;
      const range = (p: Point[]) => {
        const d = p.map(([x, y]) => x * nx + y * ny);
        return [Math.min(...d), Math.max(...d)];
      };
      const [aMin, aMax] = range(a);
      const [bMin, bMax] = range(b);
      if (Math.min(aMax, bMax) - Math.max(aMin, bMin) <= tolerance) return false;
    }
  }
  return true;
}

/** Зони, які проходять стулки дверей під час відчинення. */
export function doorSwing(o: Opening, room: RoomDimensions): Point[][] {
  const sector = (hinge: number, r: number): Point[] => {
    const dir = hinge < 0 ? 1 : -1;
    const steps = 8;
    const arc = Array.from({ length: steps + 1 }, (_, i): Point => {
      const a = (i / steps) * (Math.PI / 2);
      return [hinge + dir * r * Math.cos(a), r * Math.sin(a)];
    });
    return [[hinge, 0], ...arc];
  };
  const half = o.width / 2;
  const zones = isDoubleDoor(o.width)
    ? [sector(-half, half), sector(half, half)]
    : [sector(o.flip ? half : -half, o.width)];
  const { x, y, rotation } = wallAnchor(o.wall, o.offset, room);
  return zones.map((z) => transform(z, x, y, rotation));
}

const CHAIRS = new Set(["chair", "bar-stool"]);
const TABLES = new Set(["dining-table", "coffee-table"]);

/** Стілець, засунутий під стіл, — це нормально. */
const mayOverlap = (a: SceneObject, b: SceneObject) =>
  (CHAIRS.has(modelOf(a.itemId)) && TABLES.has(modelOf(b.itemId))) ||
  (CHAIRS.has(modelOf(b.itemId)) && TABLES.has(modelOf(a.itemId)));

export function findIssues(
  room: RoomDimensions,
  objects: SceneObject[],
  openings: Opening[],
): Issue[] {
  const issues: Issue[] = [];
  const add = (
    severity: Issue["severity"],
    kind: string,
    message: string,
    ids: string[],
  ) => issues.push({ id: [kind, ...ids].join(":"), severity, message, ids });

  const solid = objects
    .filter((o) => !isFlat(o))
    .map((o) => ({ o, shape: footprint(o) }));
  const doors = openings
    .filter((o) => o.kind === "door")
    .map((o) => ({ o, zones: doorSwing(o, room) }));

  for (const { o: door, zones } of doors)
    for (const { o, shape } of solid)
      if (zones.some((z) => polygonsOverlap(shape, z)))
        add("error", "door", `«${o.name}» перекриває «${door.name}»`, [
          o.id,
          door.id,
        ]);

  for (let i = 0; i < solid.length; i++)
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i];
      const b = solid[j];
      if (!mayOverlap(a.o, b.o) && polygonsOverlap(a.shape, b.shape))
        add("error", "overlap", `«${a.o.name}» і «${b.o.name}» перетинаються`, [
          a.o.id,
          b.o.id,
        ]);
    }

  const L = room.length * 100;
  const W = room.width * 100;
  for (const o of objects) {
    const { hx, hy } = halfExtents(o);
    if (
      o.x - hx < -TOUCH_CM ||
      o.x + hx > L + TOUCH_CM ||
      o.y - hy < -TOUCH_CM ||
      o.y + hy > W + TOUCH_CM
    )
      add("error", "outside", `«${o.name}» виходить за межі кімнати`, [o.id]);
    if (o.height > room.height * 100 + TOUCH_CM)
      add("error", "tall", `«${o.name}» вищий за стелю`, [o.id]);
  }

  for (let i = 0; i < doors.length; i++)
    for (let j = i + 1; j < doors.length; j++)
      if (
        doors[i].zones.some((z) =>
          doors[j].zones.some((y) => polygonsOverlap(z, y)),
        )
      )
        add("warning", "doors", "Двері зачіпають одні одних, коли відчиняються", [
          doors[i].o.id,
          doors[j].o.id,
        ]);

  for (const w of openings) {
    if (w.kind !== "window") continue;
    const { x, y, rotation } = wallAnchor(w.wall, w.offset, room);
    const zone = transform(
      rect(-w.width / 2, 0, w.width / 2, WINDOW_GAP_CM),
      x,
      y,
      rotation,
    );
    for (const { o, shape } of solid)
      if (o.height > w.sill + TOUCH_CM && polygonsOverlap(shape, zone))
        add("warning", "window", `«${o.name}» закриває «${w.name}»`, [
          o.id,
          w.id,
        ]);
  }

  if (!doors.length)
    add("warning", "no-door", "У кімнаті немає дверей", []);

  // Спершу помилки; порядок усередині груп сталий.
  return [
    ...issues.filter((i) => i.severity === "error"),
    ...issues.filter((i) => i.severity === "warning"),
  ];
}
