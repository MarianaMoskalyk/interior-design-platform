// Малювання кімнати по точках на 2D-плані. Модуль без React:
// прилипання точки й перетворення намальованого контуру на кімнату.
import { toGrid } from "./geometry";
import { LIMITS, outline, signedArea } from "./polygon";
import type { Point } from "./polygon";

/** Наскільки близько, у пікселях екрана, точка прилипає до кута. */
export const SNAP_PX = 12;

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Куди стане наступний кут. Без free: до першого кута (щоб замкнути),
 * до кутів поруч з іншими кімнатами (між кімнатами лишається стіна),
 * до сітки й по одній лінії з попереднім або першим кутом.
 */
export function snapDrawPoint(
  p: Point,
  draft: Point[],
  rooms: { points: Point[] }[],
  scale: number,
  free = false,
): Point {
  if (free) return { x: round1(p.x), y: round1(p.y) };
  const reach = SNAP_PX / scale; // см
  const corners = [
    ...draft.slice(0, 1),
    ...rooms.flatMap((r) => outline(r.points, LIMITS.gap)),
  ];
  // Рівна стіна від попереднього кута важливіша за кут поруч: інакше
  // стіна ледь помітно скошується до сусіднього кута.
  const last = draft[draft.length - 1];
  const keepX = last && Math.abs(p.x - last.x) < reach;
  const keepY = last && Math.abs(p.y - last.y) < reach;
  let best: Point | null = null;
  let bestD = reach;
  for (const c of corners) {
    if (keepX && Math.abs(c.x - last.x) >= 0.5) continue;
    if (keepY && Math.abs(c.y - last.y) >= 0.5) continue;
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  if (best) return { x: round1(best.x), y: round1(best.y) };

  const at = { x: toGrid(p.x), y: toGrid(p.y) };
  // Вирівнюємо по горизонталі чи вертикалі з попереднім і першим кутом.
  for (const q of [last, draft[0]]) {
    if (!q) continue;
    if (Math.abs(p.x - q.x) < reach) at.x = q.x;
    if (Math.abs(p.y - q.y) < reach) at.y = q.y;
  }
  return at;
}

/** Чи замикає точка контур: вона на першому куті. */
export const closesDraft = (p: Point, draft: Point[]) =>
  draft.length >= 3 && Math.hypot(p.x - draft[0].x, p.y - draft[0].y) < 0.5;

/**
 * Контур кімнати з намальованих кутів: без повторів підряд і в такому
 * порядку обходу, як у решти кімнат. null — замало кутів.
 */
export function draftOutline(draft: Point[]): Point[] | null {
  const same = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < 0.5;
  const pts = draft.filter((p, i) => i === 0 || !same(p, draft[i - 1]));
  while (pts.length > 1 && same(pts[0], pts[pts.length - 1])) pts.pop();
  if (pts.length < 3) return null;
  return signedArea(pts) < 0 ? [...pts].reverse() : pts;
}

/** Одна стіна: рівно дві різні точки. */
export function draftLine(draft: Point[]): [Point, Point] | null {
  const pts = draft.filter(
    (p, i) => i === 0 || Math.hypot(p.x - draft[i - 1].x, p.y - draft[i - 1].y) >= 0.5,
  );
  return pts.length === 2 ? [pts[0], pts[1]] : null;
}

/** Назва нової кімнати, якої ще немає серед кімнат. */
export function nextRoomName(names: string[]) {
  let n = names.length + 1;
  while (names.includes(`Кімната ${n}`)) n++;
  return `Кімната ${n}`;
}
