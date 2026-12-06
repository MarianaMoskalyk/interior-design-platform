import * as THREE from "three";
import { holesIn } from "./geometry";
import { archTop, isCurved } from "./arch";
import { archOf } from "../store/catalog";
import type { Opening, RoomShape } from "./geometry";
import { edgeOf, outline } from "./polygon";
import type { Point } from "./polygon";

export const WALL_THICKNESS = 0.12; // м
// Зовнішня грань трохи глибша за внутрішню грань сусідньої кімнати,
// щоб на спільній стіні вони не мерехтіли.
const DEPTH_CM = WALL_THICKNESS * 100 - 0.5;

/** Стіна з шматків навколо прорізів (прорізи не перетинаються), метри. */
export function wallGeometry(
  room: RoomShape,
  edge: number,
  openings: Opening[],
  rooms: RoomShape[],
) {
  const e = edgeOf(room.points, edge);
  const H = room.height;
  const outer = outline(room.points, DEPTH_CM);
  const along = (p: Point) => (p.x - e.a.x) * e.tx + (p.y - e.a.y) * e.ty;
  // На кутах зовнішній бік стіни довший або коротший за внутрішній.
  const outStart = along(outer[edge]);
  const outEnd = along(outer[(edge + 1) % outer.length]);

  // від, до (см), низ, верх (м); низ у кінці — для стіни над аркою, де він похилий.
  const pieces: [number, number, number, number, number?][] = [];
  let from = 0;
  for (const { opening: o, from: a, to: b } of holesIn(
    room,
    edge,
    openings,
    rooms,
  )) {
    const low = Math.min(H, o.sill / 100);
    const high = Math.min(H, (o.sill + o.height) / 100);
    pieces.push([from, a, 0, H], [a, b, 0, low]);
    const shape = archOf(o.itemId);
    if (isCurved(shape)) {
      // Над аркою стіна йде смужками, низ яких повторює склепіння.
      const top = archTop(shape, o.width, o.height);
      const mid = (a + b) / 2;
      const y = (s: number) => Math.min(H, (o.sill + top(s - mid)) / 100);
      const steps = 24;
      for (let i = 0; i < steps; i++) {
        const s0 = a + ((b - a) * i) / steps;
        const s1 = a + ((b - a) * (i + 1)) / steps;
        pieces.push([s0, s1, y(s0), H, y(s1)]);
      }
    } else pieces.push([a, b, high, H]);
    from = b;
  }
  pieces.push([from, e.length, 0, H]);

  const position: number[] = [];
  const uv: number[] = [];
  const at = (s: number, depth: number, y: number) => {
    const x = e.a.x + e.tx * s - e.nx * depth;
    const z = e.a.y + e.ty * s - e.ny * depth;
    return { v: [x / 100, y, z / 100], uv: [s / 100, y] };
  };
  type Corner = ReturnType<typeof at>;
  const quad = (a: Corner, b: Corner, c: Corner, d: Corner) => {
    for (const p of [a, b, c, a, c, d]) {
      position.push(...p.v);
      uv.push(...p.uv);
    }
  };
  for (const [a, b, lo, hi, loEnd = lo] of pieces) {
    if (b - a < 0.01 || (hi - lo < 0.001 && hi - loEnd < 0.001)) continue;
    const A = a <= 0.05 ? Math.min(outStart, b) : a;
    const B = b >= e.length - 0.05 ? Math.max(outEnd, A) : b;
    const D = DEPTH_CM;
    const [i0, i1, i2, i3] = [at(a, 0, lo), at(b, 0, loEnd), at(b, 0, hi), at(a, 0, hi)];
    const [o0, o1, o2, o3] = [at(A, D, lo), at(B, D, loEnd), at(B, D, hi), at(A, D, hi)];
    quad(i0, i1, i2, i3); // у кімнату
    quad(o1, o0, o3, o2); // назовні
    quad(i3, i2, o2, o3); // верх
    quad(i0, o0, o1, i1); // низ
    quad(i0, i3, o3, o0); // торці
    quad(i1, o1, o2, i2);
  }
  // Проріз на всю стіну: лишаємо невидимий трикутник замість порожнечі.
  if (!position.length) {
    position.push(...Array(9).fill(0));
    uv.push(...Array(6).fill(0));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Підлога або стеля за контуром кімнати, метри. */
export function flatGeometry(points: Point[], faceUp: boolean) {
  const shape = new THREE.Shape(
    points.map((p) => new THREE.Vector2(p.x / 100, p.y / 100)),
  );
  const g = new THREE.ShapeGeometry(shape);
  // Контур лежить у площині XY; кладемо його на XZ.
  g.rotateX(Math.PI / 2);
  if (faceUp) {
    const index = g.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      index.setX(i, index.getX(i + 2));
      index.setX(i + 2, a);
    }
    g.computeVertexNormals();
  }
  return g;
}
