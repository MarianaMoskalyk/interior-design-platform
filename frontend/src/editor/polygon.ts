// Геометрія багатокутників кімнати, см. Без React і Three.js.
// Кути йдуть за годинниковою стрілкою (вісь y донизу), тому
// внутрішня нормаль стіни — це напрямок стіни, повернутий на 90° за стрілкою.
// Ті самі обмеження перевіряє сервер (backend/src/projects/room-geometry.ts).

export interface Point {
  x: number;
  y: number;
}
export type Vec = readonly [number, number];

export const LIMITS = {
  rooms: 20,
  points: 30,
  wallMin: 30,
  wallMax: 2000,
  planMax: 4000,
  areaMin: 10_000, // 1 м²
  angleMin: 15,
  gap: 12, // стіна між кімнатами
};

export const round1 = (v: number) => Math.round(v * 10) / 10;

export function signedArea(pts: Point[]) {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export interface Edge {
  a: Point;
  b: Point;
  length: number;
  /** Напрямок від a до b. */
  tx: number;
  ty: number;
  /** Нормаль у кімнату. */
  nx: number;
  ny: number;
}

export function edgeOf(pts: Point[], i: number): Edge {
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const tx = (b.x - a.x) / (length || 1);
  const ty = (b.y - a.y) / (length || 1);
  return { a, b, length, tx, ty, nx: -ty, ny: tx };
}

export const edgesOf = (pts: Point[]) => pts.map((_, i) => edgeOf(pts, i));

export const perimeter = (pts: Point[]) =>
  edgesOf(pts).reduce((sum, e) => sum + e.length, 0);

export function contains(pts: Point[], p: Point) {
  let inside = false;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}

function nearestOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const k = Math.min(1, Math.max(0, t));
  return { x: a.x + dx * k, y: a.y + dy * k };
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const toSegment = (p: Point, a: Point, b: Point) =>
  dist(p, nearestOnSegment(p, a, b));

/** Найближча точка на стінах і номер стіни. */
export function nearestOnWalls(pts: Point[], p: Point) {
  let best = { edge: 0, point: pts[0], distance: Infinity };
  for (let i = 0; i < pts.length; i++) {
    const point = nearestOnSegment(p, pts[i], pts[(i + 1) % pts.length]);
    const distance = dist(p, point);
    if (distance < best.distance) best = { edge: i, point, distance };
  }
  return best;
}

export const distanceTo = (pts: Point[], p: Point) =>
  contains(pts, p) ? 0 : nearestOnWalls(pts, p).distance;

const side = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function segmentGap(a: Point, b: Point, c: Point, d: Point) {
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0)
    return 0;
  return Math.min(
    toSegment(a, c, d),
    toSegment(b, c, d),
    toSegment(c, a, b),
    toSegment(d, a, b),
  );
}

/** Відстань між двома кімнатами; 0 — перетинаються. */
export function roomsGap(a: Point[], b: Point[]) {
  if (contains(a, b[0]) || contains(b, a[0])) return 0;
  let best = Infinity;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++)
      best = Math.min(
        best,
        segmentGap(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length]),
      );
  return best;
}

/** Текст помилки у формі кімнати або null. */
export function shapeProblem(pts: Point[]): string | null {
  const n = pts.length;
  if (n < 3 || n > LIMITS.points)
    return `Кутів у кімнаті має бути від 3 до ${LIMITS.points}`;
  for (let i = 0; i < n; i++) {
    const { a, b, length } = edgeOf(pts, i);
    if (length < LIMITS.wallMin - 0.1 || length > LIMITS.wallMax + 0.1)
      return `Довжина стіни — від 0,3 до ${LIMITS.wallMax / 100} м`;
    const c = pts[(i + 2) % n];
    const cos =
      ((a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)) /
      (length * dist(b, c) || 1);
    if (cos > Math.cos((LIMITS.angleMin * Math.PI) / 180))
      return "Занадто гострий кут між стінами";
    for (let j = i + 2; j < n; j++) {
      if ((j + 1) % n === i) continue;
      const e = edgeOf(pts, j);
      if (segmentGap(a, b, e.a, e.b) < 1) return "Стіни кімнати перетинаються";
    }
  }
  if (signedArea(pts) < LIMITS.areaMin)
    return "Площа кімнати має бути не менша за 1 м²";
  return null;
}

export function boundsOf(pts: Point[]) {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

/** Текст помилки в наборі кімнат або null. */
export function roomsProblem(
  rooms: { name: string; points: Point[] }[],
): string | null {
  if (!rooms.length || rooms.length > LIMITS.rooms)
    return `Кімнат має бути від 1 до ${LIMITS.rooms}`;
  for (const r of rooms) {
    const problem = shapeProblem(r.points);
    if (problem) return problem;
  }
  const b = boundsOf(rooms.flatMap((r) => r.points));
  if (Math.max(b.width, b.height) > LIMITS.planMax + 0.1)
    return `План має бути не більший за ${LIMITS.planMax / 100} м`;
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++)
      if (roomsGap(rooms[i].points, rooms[j].points) < LIMITS.gap - 0.5)
        return `«${rooms[i].name}» і «${rooms[j].name}» стоять занадто близько`;
  return null;
}

/** Контур, зсунутий назовні на d: зовнішній бік стін. */
export function outline(pts: Point[], d: number): Point[] {
  const edges = edgesOf(pts);
  return pts.map((p, i) => {
    const e = edges[i];
    const prev = edges[(i + pts.length - 1) % pts.length];
    // Для дуже гострих кутів виступ обмежуємо.
    const k = -d / Math.max(0.2, 1 + prev.nx * e.nx + prev.ny * e.ny);
    return { x: p.x + (prev.nx + e.nx) * k, y: p.y + (prev.ny + e.ny) * k };
  });
}

function deepPoint(
  pts: Point[],
  isFree: (p: Point) => boolean,
): Point | null {
  const b = boundsOf(pts);
  const center = { x: b.cx, y: b.cy };
  let best: Point | null = null;
  let score = -Infinity;
  const steps = 12;
  for (let i = 1; i < steps; i++)
    for (let j = 1; j < steps; j++) {
      const p = {
        x: b.minX + (b.width * i) / steps,
        y: b.minY + (b.height * j) / steps,
      };
      if (!contains(pts, p) || !isFree(p)) continue;
      const s = nearestOnWalls(pts, p).distance - dist(p, center) * 0.2;
      if (s > score) {
        score = s;
        best = p;
      }
    }
  return best;
}

/** Точка глибоко всередині, за змогою вільна: для підпису й нових меблів. */
export const innerPoint = (pts: Point[], isFree?: (p: Point) => boolean): Point =>
  (isFree && deepPoint(pts, isFree)) ?? deepPoint(pts, () => true) ?? pts[0];

/** Частина відрізка стіни всередині опуклої фігури, зменшеної на tol. */
function lengthInside(e: Edge, shape: Vec[], tol: number) {
  let from = 0;
  let to = e.length;
  for (let i = 0; i < shape.length; i++) {
    const [x1, y1] = shape[i];
    const [x2, y2] = shape[(i + 1) % shape.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 1e-6) continue;
    const nx = -(y2 - y1) / len;
    const ny = (x2 - x1) / len;
    const at = (e.a.x - x1) * nx + (e.a.y - y1) * ny - tol;
    const slope = e.tx * nx + e.ty * ny;
    if (Math.abs(slope) < 1e-9) {
      if (at < 0) return 0;
    } else if (slope > 0) from = Math.max(from, -at / slope);
    else to = Math.min(to, -at / slope);
  }
  return Math.max(0, to - from);
}

/** Чи лежить опукла фігура повністю в кімнаті. */
export const shapeInside = (pts: Point[], shape: Vec[], tol = 1) =>
  shape.every(([x, y]) => distanceTo(pts, { x, y }) <= tol) &&
  edgesOf(pts).every((e) => lengthInside(e, shape, tol) <= tol);

/**
 * Відступ фігури від стіни вздовж нормалі. Враховує лише ту частину
 * фігури, що стоїть навпроти стіни; null — навпроти нічого немає.
 */
export function gapToEdge(e: Edge, shape: Vec[]) {
  let local = shape.map(
    ([x, y]): Vec => [
      (x - e.a.x) * e.tx + (y - e.a.y) * e.ty,
      (x - e.a.x) * e.nx + (y - e.a.y) * e.ny,
    ],
  );
  for (const [limit, sign] of [
    [0.1, 1],
    [e.length - 0.1, -1],
  ]) {
    const next: Vec[] = [];
    local.forEach((p, i) => {
      const q = local[(i + 1) % local.length];
      const dp = (p[0] - limit) * sign;
      const dq = (q[0] - limit) * sign;
      if (dp >= 0) next.push(p);
      if (dp * dq < 0) {
        const t = dp / (dp - dq);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    local = next;
    if (!local.length) return null;
  }
  const d = local.map((p) => p[1]);
  return { min: Math.min(...d), max: Math.max(...d) };
}
