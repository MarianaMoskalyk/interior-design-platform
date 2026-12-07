// Розкладка плитки: які плитки цілі, які підрізати, скільки купити.
// Координати в сантиметрах; модуль не залежить від React.
import type { Point } from "../editor/polygon";

export type TilePattern = "straight" | "offset" | "diagonal";
export type TileStart = "corner" | "center";

export interface TileOptions {
  /** Розмір плитки, см. */
  width: number;
  height: number;
  /** Шов, мм. */
  joint: number;
  pattern: TilePattern;
  start: TileStart;
  /** Плиток в упаковці; 0 — рахувати поштучно. */
  perBox: number;
}

export interface PlacedTile {
  /** Кути плитки на плані, см. */
  corners: Point[];
  cut: boolean;
}

export interface TileLayout {
  tiles: PlacedTile[];
  whole: number;
  cut: number;
  /** Купити: усі плитки + 5 % на бій, округлено вгору. */
  buy: number;
  boxes: number | null;
  /** Площа поверхні, м². */
  area: number;
}

/** Запас на бій і підгонку, крім підрізаних плиток. */
export const BREAKAGE = 0.05;
const MAX_TILES = 20_000;

const clean = (n: number) => Number(n.toPrecision(12));

function area(poly: Point[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** Відсікає багатокутник прямокутником (Сазерленд — Ходжмен). */
function clipToRect(poly: Point[], x0: number, y0: number, x1: number, y1: number) {
  const edges: [(p: Point) => boolean, (a: Point, b: Point) => Point][] = [
    [(p) => p.x >= x0, (a, b) => ({ x: x0, y: a.y + ((b.y - a.y) * (x0 - a.x)) / (b.x - a.x) })],
    [(p) => p.x <= x1, (a, b) => ({ x: x1, y: a.y + ((b.y - a.y) * (x1 - a.x)) / (b.x - a.x) })],
    [(p) => p.y >= y0, (a, b) => ({ x: a.x + ((b.x - a.x) * (y0 - a.y)) / (b.y - a.y), y: y0 })],
    [(p) => p.y <= y1, (a, b) => ({ x: a.x + ((b.x - a.x) * (y1 - a.y)) / (b.y - a.y), y: y1 })],
  ];
  let out = poly;
  for (const [inside, cross] of edges) {
    if (!out.length) break;
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(cross(prev, cur));
        out.push(cur);
      } else if (inside(prev)) out.push(cross(prev, cur));
    }
  }
  return out;
}

const rotate = (p: Point, c: Point, angle: number): Point => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
};

/**
 * Розкладає плитку по багатокутнику. holes — ділянки без плитки (ванна,
 * шафа, проріз). Діагональ — та сама сітка, повернута на 45°.
 */
export function layoutTiles(shape: Point[], options: TileOptions, holes: Point[][] = []): TileLayout {
  const { width, height, joint, pattern, start, perBox } = options;
  if (!(width > 0 && height > 0)) throw new RangeError("Розмір плитки: додатні числа");
  if (!(joint >= 0 && joint <= 20)) throw new RangeError("Шов: від 0 до 20 мм");
  const gap = joint / 10;
  const stepX = width + gap;
  const stepY = height + gap;
  const xs = shape.map((p) => p.x);
  const ys = shape.map((p) => p.y);
  const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  const center = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  // Сітку кладемо в повернутій системі: для діагоналі повертаємо кімнату на −45°.
  const angle = pattern === "diagonal" ? Math.PI / 4 : 0;
  const local = shape.map((p) => rotate(p, center, -angle));
  const localHoles = holes.map((h) => h.map((p) => rotate(p, center, -angle)));
  const lx = local.map((p) => p.x);
  const ly = local.map((p) => p.y);
  const lb = { x0: Math.min(...lx), y0: Math.min(...ly), x1: Math.max(...lx), y1: Math.max(...ly) };
  // Від центру — шов посередині кімнати; від кута — ціла плитка в куті.
  const originX = start === "center" ? center.x : lb.x0;
  const originY = start === "center" ? center.y : lb.y0;
  const firstRow = Math.floor((lb.y0 - originY) / stepY) - 1;
  const lastRow = Math.ceil((lb.y1 - originY) / stepY) + 1;
  const columns = Math.ceil((lb.x1 - lb.x0) / stepX) + 3;
  if ((lastRow - firstRow) * columns > MAX_TILES) throw new RangeError("Забагато плиток: збільште розмір");

  const full = width * height;
  const tiles: PlacedTile[] = [];
  let whole = 0;
  let cut = 0;
  for (let row = firstRow; row <= lastRow; row++) {
    const shift = pattern === "offset" && row % 2 !== 0 ? stepX / 2 : 0;
    const baseX = originX + shift;
    const firstCol = Math.floor((lb.x0 - baseX) / stepX) - 1;
    for (let col = firstCol; col <= firstCol + columns; col++) {
      const x0 = baseX + col * stepX;
      const y0 = originY + row * stepY;
      const x1 = x0 + width;
      const y1 = y0 + height;
      if (x1 <= lb.x0 || x0 >= lb.x1 || y1 <= lb.y0 || y0 >= lb.y1) continue;
      let covered = area(clipToRect(local, x0, y0, x1, y1));
      for (const h of localHoles) covered -= area(clipToRect(h, x0, y0, x1, y1));
      covered = clean(covered);
      if (covered < full * 0.005) continue; // зачепили краєм — не плитка
      const isCut = covered < full * 0.995;
      if (isCut) cut++;
      else whole++;
      tiles.push({
        corners: [
          { x: x0, y: y0 },
          { x: x1, y: y0 },
          { x: x1, y: y1 },
          { x: x0, y: y1 },
        ].map((p) => rotate(p, center, angle)),
        cut: isCut,
      });
    }
  }
  const buy = Math.ceil(clean((whole + cut) * (1 + BREAKAGE)));
  const surface = area(shape) - holes.reduce((s, h) => s + area(h), 0);
  return {
    tiles,
    whole,
    cut,
    buy,
    boxes: perBox > 0 ? Math.ceil(buy / perBox) : null,
    area: Math.round(surface) / 10_000,
  };
}

/** Розгортка стіни: прямокутник довжина × смуга, прорізи — дірки. */
export function wallStrip(
  length: number,
  band: { from: number; to: number },
  openings: { from: number; to: number; bottom: number; top: number }[],
) {
  const shape: Point[] = [
    { x: 0, y: band.from },
    { x: length, y: band.from },
    { x: length, y: band.to },
    { x: 0, y: band.to },
  ];
  const holes = openings
    .map((o) => ({
      x0: Math.max(0, o.from),
      x1: Math.min(length, o.to),
      y0: Math.max(band.from, o.bottom),
      y1: Math.min(band.to, o.top),
    }))
    .filter((r) => r.x1 > r.x0 && r.y1 > r.y0)
    .map((r) => [
      { x: r.x0, y: r.y0 },
      { x: r.x1, y: r.y0 },
      { x: r.x1, y: r.y1 },
      { x: r.x0, y: r.y1 },
    ]);
  return { shape, holes };
}
