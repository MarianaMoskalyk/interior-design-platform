// Геометрія кімнат на плані, см. Ті самі правила, що й у редакторі
// (frontend/src/editor/polygon.ts).
export type Point = { x: number; y: number };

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

export function signedArea(pts: Point[]) {
  let sum = 0;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  });
  return sum / 2;
}

export function edge(pts: Point[], i: number) {
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  return { a, b, length: Math.hypot(b.x - a.x, b.y - a.y) };
}

export function contains(pts: Point[], p: Point) {
  let inside = false;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  });
  return inside;
}

function toSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const k = Math.min(1, Math.max(0, t));
  return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k);
}

export const distance = (pts: Point[], p: Point) =>
  contains(pts, p)
    ? 0
    : Math.min(
        ...pts.map((a, i) => toSegment(p, a, pts[(i + 1) % pts.length])),
      );

const side = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

const crosses = (a: Point, b: Point, c: Point, d: Point) =>
  side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

function segmentGap(a: Point, b: Point, c: Point, d: Point) {
  if (crosses(a, b, c, d)) return 0;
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
        segmentGap(
          a[i],
          a[(i + 1) % a.length],
          b[j],
          b[(j + 1) % b.length],
        ),
      );
  return best;
}

/** Текст помилки у формі кімнати або null. */
export function shapeProblem(pts: Point[]): string | null {
  const n = pts.length;
  if (n < 3 || n > LIMITS.points)
    return `Кутів у кімнаті має бути від 3 до ${LIMITS.points}`;
  for (let i = 0; i < n; i++) {
    const { a, b, length } = edge(pts, i);
    if (length < LIMITS.wallMin - 0.1 || length > LIMITS.wallMax + 0.1)
      return `Довжина стіни — від ${LIMITS.wallMin / 100} до ${LIMITS.wallMax / 100} м`;
    const c = pts[(i + 2) % n];
    const cos =
      ((a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)) /
      (length * Math.hypot(c.x - b.x, c.y - b.y) || 1);
    if (cos > Math.cos((LIMITS.angleMin * Math.PI) / 180))
      return 'Занадто гострий кут між стінами';
    for (let j = i + 2; j < n; j++) {
      if ((j + 1) % n === i) continue;
      const e = edge(pts, j);
      if (segmentGap(a, b, e.a, e.b) < 1) return 'Стіни кімнати перетинаються';
    }
  }
  if (Math.abs(signedArea(pts)) < LIMITS.areaMin)
    return 'Площа кімнати має бути не менша за 1 м²';
  return null;
}

export function bounds(rooms: { points: Point[] }[]) {
  const all = rooms.flatMap((r) => r.points);
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}
