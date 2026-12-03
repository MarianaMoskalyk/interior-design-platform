import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { isHorizontal } from "./geometry";
import type { Opening, RoomDimensions, Wall } from "./geometry";

export const WALL_THICKNESS = 0.12; // м
const T = WALL_THICKNESS;

/** Стіна з прямокутних шматків навколо прорізів (прорізи не перетинаються). */
export function wallGeometry(wall: Wall, openings: Opening[], room: RoomDimensions) {
  const { length: L, width: W, height: H } = room;
  const horizontal = isHorizontal(wall);
  const len = horizontal ? L : W;
  const boxes: [number, number, number, number][] = []; // від, до, низ, верх
  const extra = horizontal ? T : 0; // кути закривають північна й південна
  let from = -extra;
  const sorted = openings
    .filter((o) => o.wall === wall)
    .sort((p, q) => p.offset - q.offset);
  for (const o of sorted) {
    const a = (o.offset - o.width / 2) / 100;
    const b = (o.offset + o.width / 2) / 100;
    const low = o.sill / 100;
    const high = (o.sill + o.height) / 100;
    boxes.push([from, a, 0, H], [a, b, 0, low], [a, b, high, H]);
    from = b;
  }
  boxes.push([from, len + extra, 0, H]);

  const out = wall === "north" || wall === "west" ? -1 : 1;
  const across = (out * ((horizontal ? W : L) + T)) / 2;
  const parts = boxes
    .filter(([a, b, lo, hi]) => b - a > 0.001 && hi - lo > 0.001)
    .map(([a, b, lo, hi]) => {
      const along = (a + b) / 2 - len / 2;
      const y = (lo + hi) / 2;
      return horizontal
        ? new THREE.BoxGeometry(b - a, hi - lo, T).translate(along, y, across)
        : new THREE.BoxGeometry(T, hi - lo, b - a).translate(across, y, along);
    });
  // Проріз на всю стіну: лишаємо невидимо тонкий шматок замість порожнечі.
  if (!parts.length) parts.push(new THREE.BoxGeometry(0.001, 0.001, 0.001));
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  // UV у метрах, щоб малюнок був однаковий на всіх шматках стіни.
  const pos = merged.getAttribute("position");
  const uv = merged.getAttribute("uv");
  for (let i = 0; i < pos.count; i++)
    uv.setXY(i, horizontal ? pos.getX(i) : pos.getZ(i), pos.getY(i));
  return merged;
}
