import {
  footprint,
  holesIn,
  isDoubleDoor,
  isFlat,
  ownerRoom,
  transform,
  verticalRange,
  wallAnchor,
} from "./geometry";
import type { Opening, RoomShape, SceneObject } from "./geometry";
import { shapeInside } from "./polygon";
import type { Vec } from "./polygon";
import { isCurtains, modelOf } from "../store/catalog";

// Пошук помилок планування. Чисті функції: без React і Three.js.

export interface Issue {
  id: string;
  severity: "error" | "warning";
  message: string;
  /** Елементи, яких це стосується; перший вибирається після кліку. */
  ids: string[];
}

const TOUCH_CM = 1; // дотик і похибка округлення — не помилка
const WINDOW_GAP_CM = 30; // смуга перед вікном, яку не варто закривати

const rect = (x1: number, y1: number, x2: number, y2: number): Vec[] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];

/** Чи перетинаються опуклі багатокутники (теорема про розділювальну вісь). */
export function polygonsOverlap(a: Vec[], b: Vec[], tolerance = TOUCH_CM) {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1e-6) continue;
      const nx = (y2 - y1) / len;
      const ny = -(x2 - x1) / len;
      const range = (p: Vec[]) => {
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
export function doorSwing(o: Opening, rooms: RoomShape[]): Vec[][] {
  const sector = (hinge: number, r: number): Vec[] => {
    const dir = hinge < 0 ? 1 : -1;
    const steps = 8;
    const arc = Array.from({ length: steps + 1 }, (_, i): Vec => {
      const a = (i / steps) * (Math.PI / 2);
      return [hinge + dir * r * Math.cos(a), r * Math.sin(a)];
    });
    return [[hinge, 0], ...arc];
  };
  const half = o.width / 2;
  const zones = isDoubleDoor(o.width)
    ? [sector(-half, half), sector(half, half)]
    : [sector(o.flip ? half : -half, o.width)];
  const { x, y, rotation } = wallAnchor(o, rooms);
  return zones.map((z) => transform(z, x, y, rotation));
}

const CHAIRS = new Set(["chair", "bar-stool"]);
const TABLES = new Set(["dining-table", "coffee-table"]);

/** Чи займають об'єкти спільну висоту: картина над диваном не заважає йому. */
const sameHeight = (
  a: Pick<SceneObject, "height" | "elevation">,
  b: Pick<SceneObject, "height" | "elevation">,
) => {
  const A = verticalRange(a);
  const B = verticalRange(b);
  return Math.min(A.top, B.top) - Math.max(A.bottom, B.bottom) > TOUCH_CM;
};

/**
 * Стілець, засунутий під стіл, — це нормально. Штори м'які й висять перед
 * меблями біля вікна, тож теж нікому не заважають.
 */
const mayOverlap = (a: SceneObject, b: SceneObject) =>
  isCurtains(a.itemId) ||
  isCurtains(b.itemId) ||
  (CHAIRS.has(modelOf(a.itemId)) && TABLES.has(modelOf(b.itemId))) ||
  (CHAIRS.has(modelOf(b.itemId)) && TABLES.has(modelOf(a.itemId)));

export function findIssues(
  rooms: RoomShape[],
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
    .map((o) => ({ o, zones: doorSwing(o, rooms) }));

  for (const { o: door, zones } of doors)
    for (const { o, shape } of solid)
      if (
        sameHeight(o, { height: door.height, elevation: 0 }) &&
        zones.some((z) => polygonsOverlap(shape, z))
      )
        add("error", "door", `«${o.name}» перекриває «${door.name}»`, [
          o.id,
          door.id,
        ]);

  for (let i = 0; i < solid.length; i++)
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i];
      const b = solid[j];
      if (
        !mayOverlap(a.o, b.o) &&
        sameHeight(a.o, b.o) &&
        polygonsOverlap(a.shape, b.shape)
      )
        add("error", "overlap", `«${a.o.name}» і «${b.o.name}» перетинаються`, [
          a.o.id,
          b.o.id,
        ]);
    }

  for (const o of objects) {
    const room = ownerRoom(rooms, o);
    if (!shapeInside(room.points, footprint(o), TOUCH_CM + 0.5))
      add("error", "outside", `«${o.name}» виходить за межі кімнати`, [o.id]);
    if (verticalRange(o).top > room.height * 100 + TOUCH_CM)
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
    const { x, y, rotation } = wallAnchor(w, rooms);
    const zone = transform(
      rect(-w.width / 2, 0, w.width / 2, WINDOW_GAP_CM),
      x,
      y,
      rotation,
    );
    for (const { o, shape } of solid)
      if (
        !isCurtains(o.itemId) &&
        sameHeight(o, { height: w.height, elevation: w.sill }) &&
        polygonsOverlap(shape, zone)
      )
        add("warning", "window", `«${o.name}» закриває «${w.name}»`, [
          o.id,
          w.id,
        ]);
  }

  // Двері на спільній стіні ведуть в обидві кімнати. Прохід без дверей
  // від самої підлоги теж годиться як вхід.
  for (const room of rooms) {
    const hasDoor = room.points.some((_, edge) =>
      holesIn(room, edge, openings, rooms).some(
        ({ opening: o }) =>
          o.kind === "door" || (o.kind === "opening" && o.sill < 1),
      ),
    );
    if (hasDoor) continue;
    issues.push({
      id: `no-door:${room.id}`,
      severity: "warning",
      message:
        rooms.length > 1
          ? `У кімнаті «${room.name}» немає дверей`
          : "У кімнаті немає дверей",
      ids: [],
    });
  }

  // Спершу помилки; порядок усередині груп сталий.
  return [
    ...issues.filter((i) => i.severity === "error"),
    ...issues.filter((i) => i.severity === "warning"),
  ];
}
