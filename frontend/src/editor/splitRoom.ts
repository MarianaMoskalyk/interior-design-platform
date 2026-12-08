// Одна стіна всередині готової кімнати: перегородка ділить кімнату на дві.
import { placeOpening, wallAnchor } from "./geometry";
import type { Opening, RoomShape } from "./geometry";
import {
  LIMITS,
  contains,
  edgeOf,
  edgesOf,
  round1,
  shapeProblem,
} from "./polygon";
import type { Point } from "./polygon";
import type { Edited, Layout } from "./roomEdit";

/** Наскільки кінець стіни може не дійти до стіни кімнати чи вийти за неї, см. */
const REACH_CM = 40;
const OVERSHOOT_CM = 100;

const fail = (error: string) => ({ layout: null, error }) as const;

/** Частина многокутника, де f(p) ≥ 0 (Сазерленд — Ходжман). */
function clip(pts: Point[], f: (p: Point) => number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  // Округлюємо й прибираємо кути, що злилися.
  const round = out.map((p) => ({ x: round1(p.x), y: round1(p.y) }));
  return round.filter((p, i) => {
    const q = round[(i + 1) % round.length];
    return Math.hypot(q.x - p.x, q.y - p.y) >= 1;
  });
}

/** Нове місце дверей чи вікна на одній зі стін двох частин; null — на перегородці. */
function moveOpening(
  o: Opening,
  rooms: RoomShape[],
  parts: { id: string; points: Point[] }[],
): Opening | null {
  const at = wallAnchor(o, rooms);
  const was = edgeOf(rooms.find((r) => r.id === o.roomId)!.points, o.edge);
  for (const part of parts)
    for (const [edge, e] of edgesOf(part.points).entries()) {
      if (e.tx * was.tx + e.ty * was.ty < 0.999) continue;
      const dx = at.x - e.a.x;
      const dy = at.y - e.a.y;
      if (Math.abs(dx * e.nx + dy * e.ny) > 1) continue;
      const offset = dx * e.tx + dy * e.ty;
      if (offset < -0.5 || offset > e.length + 0.5) continue;
      return { ...o, roomId: part.id, edge, offset: round1(offset) };
    }
  return null;
}

/**
 * Ділить кімнату стіною від a до b. Більша частина лишається тією самою
 * кімнатою, меншу робить make. Між частинами — звичайна стіна 12 см.
 */
export function splitRoom<R extends RoomShape>(
  layout: Layout<R>,
  a: Point,
  b: Point,
  make: (from: R, points: Point[]) => R,
): Edited<R> {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < LIMITS.wallMin)
    return fail("Стіна закоротка: проведіть її від стіни до стіни");
  const tx = (b.x - a.x) / len;
  const ty = (b.y - a.y) / len;
  const side = (p: Point) => (p.x - a.x) * -ty + (p.y - a.y) * tx;
  const along = (p: Point) => (p.x - a.x) * tx + (p.y - a.y) * ty;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const room = layout.rooms.find((r) => contains(r.points, mid));
  if (!room)
    return fail(
      "Одну стіну можна провести лише всередині кімнати. Щоб намалювати нову кімнату, позначте щонайменше 3 кути.",
    );

  // Де пряма перетинає стіни кімнати: має бути рівно два місця.
  const cuts: number[] = [];
  for (const e of edgesOf(room.points)) {
    const fa = side(e.a);
    const fb = side(e.b);
    if ((fa > 0) === (fb > 0)) continue;
    const t = fa / (fa - fb);
    cuts.push(along({ x: e.a.x + (e.b.x - e.a.x) * t, y: e.a.y + (e.b.y - e.a.y) * t }));
  }
  if (cuts.length !== 2)
    return fail("Тут стіна поділила б кімнату більше ніж на дві частини");
  const [from, to] = cuts.sort((x, y) => x - y);
  // Кінець далеко перед стіною — стіна не дійшла; далеко за нею — це вже не перегородка.
  if (from < -REACH_CM || to > len + REACH_CM)
    return fail("Доведіть стіну до стін кімнати з обох боків");
  if (from > OVERSHOOT_CM || to < len - OVERSHOOT_CM)
    return fail("Стіна має йти від однієї стіни кімнати до іншої");

  const half = LIMITS.gap / 2;
  const left = clip(room.points, (p) => side(p) - half);
  const right = clip(room.points, (p) => -side(p) - half);
  for (const part of [left, right]) {
    const problem = shapeProblem(part);
    if (problem) return fail(`Після поділу: ${problem.toLowerCase()}`);
  }
  const area = (pts: Point[]) =>
    pts.reduce((s, p, i) => {
      const q = pts[(i + 1) % pts.length];
      return s + p.x * q.y - q.x * p.y;
    }, 0);
  const [big, small] =
    area(left) >= area(right) ? [left, right] : [right, left];
  const kept = { ...room, points: big };
  const made = make(room, small);
  const rooms = layout.rooms.flatMap((r) => (r.id === room.id ? [kept, made] : [r]));

  // Двері й вікна кімнати переходять на стіни тієї частини, де опинилися.
  const parts = [kept, made];
  const placed: Opening[] = layout.openings.filter((o) => o.roomId !== room.id);
  for (const o of layout.openings.filter((x) => x.roomId === room.id)) {
    const moved = moveOpening(o, layout.rooms, parts);
    const fits = moved && placeOpening(moved, placed, rooms);
    if (!fits)
      return fail(`Стіна пройшла б крізь «${o.name}». Проведіть її трохи далі.`);
    placed.push(fits);
  }

  return {
    error: null,
    layout: {
      rooms,
      openings: layout.openings.map((o) => placed.find((p) => p.id === o.id)!),
      // Меблі лишаються на місцях; ті, що стоять на новій стіні, покаже перевірка.
      objects: layout.objects,
    },
  };
}
