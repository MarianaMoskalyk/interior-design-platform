import {
  nearestSpot,
  ownerRoom,
  placeOpening,
  toGrid,
  wallAnchor,
} from "./geometry";
import type { Opening, RoomShape, SceneObject } from "./geometry";
import {
  LIMITS,
  boundsOf,
  edgeOf,
  innerPoint,
  roomsGap,
  roomsProblem,
  round1,
} from "./polygon";
import type { Point } from "./polygon";

// Зміни кімнат: розміри стін, кути, нові кімнати. Чисті функції:
// повертають нове планування або пояснення, чому так не можна.
export interface Layout<R extends RoomShape = RoomShape> {
  rooms: R[];
  objects: SceneObject[];
  openings: Opening[];
}
export type Edited<R extends RoomShape = RoomShape> =
  | { layout: Layout<R>; error: null }
  | { layout: null; error: string };

const fail = (error: string) => ({ layout: null, error }) as const;
const MISSING = fail("Кімнати вже немає");
const noFit = (o: Opening) =>
  `«${o.name}» не поміщається на стіні. Зменште або видаліть цей елемент.`;

const find = <R extends RoomShape>(layout: Layout<R>, id: string) =>
  layout.rooms.find((r) => r.id === id);

/** Кут нового контуру; from — номери старих стін, що тепер починаються тут. */
interface Corner {
  p: Point;
  from: number[];
}

const corners = (points: Point[]): Corner[] =>
  points.map((p, i) => ({ p, from: [i] }));

/** Прибирає стіни нульової довжини, що лишилися після руху. */
const tidy = (list: Corner[]) =>
  list.filter((c, i) => {
    const next = list[(i + 1) % list.length];
    return Math.hypot(next.p.x - c.p.x, next.p.y - c.p.y) >= 1;
  });

/** Ставить двері кімнати на нові місця й рухає її меблі. */
function place<R extends RoomShape>(
  before: Layout<R>,
  rooms: R[],
  roomId: string,
  own: Opening[],
  moveObject: (o: SceneObject) => SceneObject,
): Edited<R> {
  const done = before.openings.filter((o) => o.roomId !== roomId);
  for (const o of own) {
    const placed = placeOpening(o, done, rooms);
    if (!placed) return fail(noFit(o));
    done.push(placed);
  }
  return {
    error: null,
    layout: {
      rooms,
      openings: before.openings.map((o) => done.find((d) => d.id === o.id)!),
      objects: before.objects.map((o) =>
        ownerRoom(before.rooms, o).id === roomId ? moveObject(o) : o,
      ),
    },
  };
}

/** Замінює контур кімнати: двері й меблі лишаються там, де стояли. */
function reshape<R extends RoomShape>(
  layout: Layout<R>,
  room: R,
  list: Corner[],
): Edited<R> {
  const kept = tidy(list);
  const points = kept.map(({ p }) => ({ x: round1(p.x), y: round1(p.y) }));
  const rooms = layout.rooms.map((r) =>
    r.id === room.id ? { ...r, points } : r,
  );
  const problem = roomsProblem(rooms);
  if (problem) return fail(problem);

  const own: Opening[] = [];
  for (const o of layout.openings) {
    if (o.roomId !== room.id) continue;
    const at = wallAnchor(o, layout.rooms);
    const options = kept.flatMap((c, edge) => {
      if (!c.from.includes(o.edge)) return [];
      const e = edgeOf(points, edge);
      const offset = (at.x - e.a.x) * e.tx + (at.y - e.a.y) * e.ty;
      const beyond = Math.max(0, -offset, offset - e.length);
      return [{ o: { ...o, edge, offset }, beyond }];
    });
    options.sort((a, b) => a.beyond - b.beyond);
    if (!options.length) return fail(noFit(o));
    own.push(options[0].o);
  }
  return place(
    layout,
    rooms,
    room.id,
    own,
    (o) => nearestSpot(o, points) ?? { ...o, ...innerPoint(points) },
  );
}

/** Переносить кут у точку. */
export function moveCorner<R extends RoomShape>(
  layout: Layout<R>,
  roomId: string,
  index: number,
  to: Point,
): Edited<R> {
  const room = find(layout, roomId);
  if (!room) return MISSING;
  const list = corners(room.points);
  list[index].p = to;
  return reshape(layout, room, list);
}

/**
 * Куди зсунеться кут, якщо стіна відійде на d у напрямку out, а сусідня
 * стіна (напрямок t) лише подовжиться. null — сусідня йде майже рівно далі.
 */
function slide(p: Point, t: Point, out: Point, d: number): Point | null {
  const k = t.x * out.x + t.y * out.y;
  if (Math.abs(k) < 0.2) return null;
  return { x: p.x + (t.x * d) / k, y: p.y + (t.y * d) / k };
}

/** Посуває стіну назовні на d см; сусідні стіни подовжуються. */
export function moveWall<R extends RoomShape>(
  layout: Layout<R>,
  roomId: string,
  index: number,
  d: number,
): Edited<R> {
  const room = find(layout, roomId);
  if (!room) return MISSING;
  if (Math.abs(d) < 0.05) return { layout, error: null };
  const n = room.points.length;
  const e = edgeOf(room.points, index);
  const prev = edgeOf(room.points, (index + n - 1) % n);
  const next = edgeOf(room.points, (index + 1) % n);
  const out = { x: -e.nx, y: -e.ny };
  const shift = (p: Point) => ({ x: p.x + out.x * d, y: p.y + out.y * d });
  const start = slide(e.a, { x: prev.tx, y: prev.ty }, out, d);
  const end = slide(e.b, { x: next.tx, y: next.ty }, out, d);
  const list = room.points.flatMap((p, i): Corner[] => {
    if (i === index)
      return [
        // Сусідня стіна йде рівно далі, тому між ними з'являється сходинка.
        ...(start ? [] : [{ p, from: [] }]),
        { p: start ?? shift(p), from: [i] },
        ...(end ? [] : [{ p: shift(e.b), from: [] }]),
      ];
    return [{ p: i === (index + 1) % n ? (end ?? p) : p, from: [i] }];
  });
  return reshape(layout, room, list);
}

/** Задає довжину стіни: її кінець зсувається разом із наступною стіною. */
export function setWallLength<R extends RoomShape>(
  layout: Layout<R>,
  roomId: string,
  index: number,
  length: number,
): Edited<R> {
  const room = find(layout, roomId);
  if (!room) return MISSING;
  const n = room.points.length;
  const e = edgeOf(room.points, index);
  const d = length - e.length;
  const list = corners(room.points);
  // У трикутнику рухаємо лише один кут.
  for (const step of n === 3 ? [1] : [1, 2]) {
    const c = list[(index + step) % n];
    c.p = { x: c.p.x + e.tx * d, y: c.p.y + e.ty * d };
  }
  return reshape(layout, room, list);
}

/** Додає кут на стіні; at — см від її початку. */
export function splitWall<R extends RoomShape>(
  layout: Layout<R>,
  roomId: string,
  index: number,
  at?: number,
): Edited<R> {
  const room = find(layout, roomId);
  if (!room) return MISSING;
  const e = edgeOf(room.points, index);
  if (e.length < LIMITS.wallMin * 2)
    return fail("Стіна закоротка, щоб її ділити");
  const s = Math.min(
    Math.max(at ?? e.length / 2, LIMITS.wallMin),
    e.length - LIMITS.wallMin,
  );
  const list = corners(room.points);
  list.splice(index + 1, 0, {
    p: { x: e.a.x + e.tx * s, y: e.a.y + e.ty * s },
    from: [index],
  });
  return reshape(layout, room, list);
}

/** Прибирає кут: дві стіни стають однією. */
export function removeCorner<R extends RoomShape>(
  layout: Layout<R>,
  roomId: string,
  index: number,
): Edited<R> {
  const room = find(layout, roomId);
  if (!room) return MISSING;
  if (room.points.length <= 3)
    return fail("У кімнаті має лишитися хоча б 3 кути");
  const list = corners(room.points);
  list[(index + list.length - 1) % list.length].from.push(index);
  list.splice(index, 1);
  return reshape(layout, room, list);
}

export function setRoomHeight<R extends RoomShape>(
  layout: Layout<R>,
  roomId: string,
  height: number,
): Edited<R> {
  if (!find(layout, roomId)) return MISSING;
  const rooms = layout.rooms.map((r) =>
    r.id === roomId ? { ...r, height } : r,
  );
  const own = layout.openings.filter((o) => o.roomId === roomId);
  return place(layout, rooms, roomId, own, (o) => o);
}

/** Пересуває кімнату разом із меблями. */
export function moveRoom<R extends RoomShape>(
  layout: Layout<R>,
  roomId: string,
  dx: number,
  dy: number,
): Edited<R> {
  const shift = <T extends Point>(p: T): T => ({
    ...p,
    x: round1(p.x + dx),
    y: round1(p.y + dy),
  });
  if (!find(layout, roomId)) return MISSING;
  const rooms = layout.rooms.map((r) =>
    r.id === roomId ? { ...r, points: r.points.map((p) => shift(p)) } : r,
  );
  const problem = roomsProblem(rooms);
  if (problem) return fail(problem);
  const own = layout.openings.filter((o) => o.roomId === roomId);
  return place(layout, rooms, roomId, own, (o) => shift(o));
}

/** Додає кімнату поруч із вказаною; її контур починається в точці (0, 0). */
export function addRoom<R extends RoomShape>(
  layout: Layout<R>,
  room: R,
  besideId: string,
): Edited<R> {
  const beside = find(layout, besideId) ?? layout.rooms[0];
  const own = boundsOf(room.points);
  const b = boundsOf(beside.points);
  const all = boundsOf(layout.rooms.flatMap((r) => r.points));
  const g = LIMITS.gap;
  const tries = [
    [b.maxX + g, b.minY],
    [b.minX, b.maxY + g],
    [b.minX - g - own.width, b.minY],
    [b.minX, b.minY - g - own.height],
    [all.maxX + g, all.minY],
    [all.minX, all.maxY + g],
  ];
  let error: string | null = null;
  for (const [x, y] of tries) {
    const points = room.points.map((p) => ({ x: p.x + x, y: p.y + y }));
    const rooms = [...layout.rooms, { ...room, points }];
    const problem = roomsProblem(rooms);
    if (!problem) return { error: null, layout: { ...layout, rooms } };
    error ??= problem;
  }
  return fail(error ?? "Для кімнати немає місця");
}

/** Ставить намальовану кімнату саме туди, де її намалювали. */
export function placeRoom<R extends RoomShape>(
  layout: Layout<R>,
  room: R,
): Edited<R> {
  const rooms = [...layout.rooms, room];
  const problem = roomsProblem(rooms);
  return problem ? fail(problem) : { error: null, layout: { ...layout, rooms } };
}

/** Видаляє кімнату з усім, що в ній є. */
export function removeRoom<R extends RoomShape>(
  layout: Layout<R>,
  roomId: string,
): Edited<R> {
  if (layout.rooms.length < 2) return fail("Єдину кімнату видалити не можна");
  return {
    error: null,
    layout: {
      rooms: layout.rooms.filter((r) => r.id !== roomId),
      openings: layout.openings.filter((o) => o.roomId !== roomId),
      objects: layout.objects.filter(
        (o) => ownerRoom(layout.rooms, o).id !== roomId,
      ),
    },
  };
}

// --- Прилипання під час руху ---
const NEAR_ROOM_CM = 15;
const NEAR_OWN_CM = 8;
type Axis = "x" | "y";

/** Де варто стати біля інших кімнат: упритул через стіну або врівень. */
const guides = (rooms: RoomShape[], exceptId: string, axis: Axis) =>
  rooms
    .filter((r) => r.id !== exceptId)
    .flatMap((r) => r.points)
    .flatMap((p) => [p[axis] - LIMITS.gap, p[axis], p[axis] + LIMITS.gap]);

function nearest(v: number, list: number[], limit: number) {
  let best: number | null = null;
  for (const g of list)
    if (
      Math.abs(g - v) <= limit &&
      (best === null || Math.abs(g - v) < Math.abs(best - v))
    )
      best = g;
  return best;
}

export function snapCorner(
  layout: Layout,
  roomId: string,
  index: number,
  p: Point,
): Point {
  const room = find(layout, roomId)!;
  const own = room.points.filter((_, i) => i !== index);
  const axis = (k: Axis) =>
    nearest(p[k], own.map((q) => q[k]), NEAR_OWN_CM) ??
    nearest(p[k], guides(layout.rooms, roomId, k), NEAR_OWN_CM) ??
    toGrid(p[k]);
  return { x: axis("x"), y: axis("y") };
}

/** На скільки посунути стіну назовні. */
export function snapWall(
  layout: Layout,
  roomId: string,
  index: number,
  d: number,
) {
  const room = find(layout, roomId)!;
  const e = edgeOf(room.points, index);
  const k =
    Math.abs(e.nx) > 0.999 ? "x" : Math.abs(e.ny) > 0.999 ? "y" : null;
  if (!k) return toGrid(d);
  const out = k === "x" ? -e.nx : -e.ny;
  const v = e.a[k] + d * out;
  const at =
    nearest(v, guides(layout.rooms, roomId, k), NEAR_ROOM_CM) ??
    nearest(v, room.points.map((p) => p[k]), NEAR_OWN_CM) ??
    toGrid(v);
  return (at - e.a[k]) * out;
}

/** Зсув кімнати. */
export function snapRoom(layout: Layout, roomId: string, d: Point): Point {
  const room = find(layout, roomId)!;
  const moved = room.points.map((p) => ({ x: p.x + d.x, y: p.y + d.y }));
  // Поки інші кімнати далеко, рівняємо лише за сіткою.
  const near = layout.rooms.some(
    (r) => r.id !== roomId && roomsGap(r.points, moved) < 60,
  );
  const axis = (k: Axis) => {
    const first = room.points[0][k];
    let best: number | null = null;
    if (near) {
      const list = guides(layout.rooms, roomId, k);
      for (const p of room.points) {
        const g = nearest(p[k] + d[k], list, NEAR_ROOM_CM);
        if (g === null) continue;
        if (best === null || Math.abs(g - p[k] - d[k]) < Math.abs(best - d[k]))
          best = g - p[k];
      }
    }
    return best ?? toGrid(first + d[k]) - first;
  };
  return { x: axis("x"), y: axis("y") };
}
