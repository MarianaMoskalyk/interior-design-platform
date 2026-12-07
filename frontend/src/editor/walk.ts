import type { Opening, Point, RoomShape } from "./geometry";
import { contains, edgeOf, innerPoint, nearestOnWalls } from "./polygon";

/** Висота очей, м. */
export const EYE_HEIGHT = 1.6;
/** Швидкість ходьби, см/с. */
export const WALK_SPEED = 140;
/** Ближче за це до стіни не підходимо, см. */
const WALL_MARGIN = 20;
/** Наскільки далеко від грані стіни тягнеться прохід крізь двері, см. */
const PASSAGE_DEPTH = 45;
/** Зазор між одвірками й «плечима», см. */
const JAMB = 12;

/** Точка в кімнаті, не впритул до стін. */
const insideRoom = (room: RoomShape, p: Point) =>
  contains(room.points, p) &&
  nearestOnWalls(room.points, p).distance >= WALL_MARGIN;

/** Точка у прорізі дверей чи арки: крізь нього проходимо в сусідню кімнату. */
function inPassage(o: Opening, rooms: RoomShape[], p: Point) {
  if (o.kind === "window" || o.sill > 0) return false;
  const room = rooms.find((r) => r.id === o.roomId);
  if (!room) return false;
  const e = edgeOf(room.points, o.edge);
  const dx = p.x - e.a.x;
  const dy = p.y - e.a.y;
  const along = dx * e.tx + dy * e.ty - o.offset;
  const depth = dx * e.nx + dy * e.ny;
  return (
    Math.abs(along) <= o.width / 2 - JAMB && Math.abs(depth) <= PASSAGE_DEPTH
  );
}

/** Чи може тут стояти людина. */
export const canStand = (p: Point, rooms: RoomShape[], openings: Opening[]) =>
  rooms.some((r) => insideRoom(r, p)) ||
  openings.some((o) => inPassage(o, rooms, p));

/**
 * Крок із ковзанням уздовж стін: якщо прямо не можна, пробуємо рух лише
 * по одній осі. Із недозволеного місця виходити можна будь-куди.
 */
export function step(
  from: Point,
  dx: number,
  dy: number,
  rooms: RoomShape[],
  openings: Opening[],
): Point {
  if (!canStand(from, rooms, openings)) return { x: from.x + dx, y: from.y + dy };
  const tries = [
    { x: from.x + dx, y: from.y + dy },
    { x: from.x + dx, y: from.y },
    { x: from.x, y: from.y + dy },
  ];
  return tries.find((p) => canStand(p, rooms, openings)) ?? from;
}

/** Звідки почати прогулянку: глибоко в кімнаті. */
export const startPoint = (room: RoomShape) => innerPoint(room.points);

/** Зміщення на плані (см) для натиснутих клавіш і повороту погляду. */
export function walkDelta(
  keys: { forward: number; right: number },
  yaw: number,
  distance: number,
) {
  // yaw = 0 — дивимося на −z, тобто на «північ» плану (−y).
  const fx = -Math.sin(yaw);
  const fy = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const ry = -Math.sin(yaw);
  let x = fx * keys.forward + rx * keys.right;
  let y = fy * keys.forward + ry * keys.right;
  const len = Math.hypot(x, y);
  if (len === 0) return { x: 0, y: 0 };
  x = (x / len) * distance;
  y = (y / len) * distance;
  return { x, y };
}

/** Ім'я файлу знімка: назва проєкту без заборонених символів. */
export const snapshotName = (title: string) =>
  `${
    title
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "RoomPlan"
  } — 3D.png`;
