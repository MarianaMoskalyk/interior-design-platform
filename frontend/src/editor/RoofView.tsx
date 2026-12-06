import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { roofBase, ridgeHeight } from "../calc/roof";
import { floorHeight } from "../store/floors";
import { useRoomStore } from "../store/roomStore";
import type { Room, Roof } from "../store/roomStore";
import { surfaceTexture } from "../store/textures";
import { findMaterial } from "./useEstimate";

// Дах над верхнім поверхом. Видно, лише коли відкрито верхній поверх
// і дах увімкнено кнопкою: інакше він закриває кімнати згори.
const FLAT_THICKNESS = 0.2; // м
const GABLE_COLOR = "#e9e4da"; // фронтони — трикутні стіни під схилами
const noRaycast = () => null;

/** Текстура в метрах світу, щоб черепиця мала справжній розмір. */
function worldUv(g: THREE.BufferGeometry) {
  const pos = g.getAttribute("position");
  const normal = g.getAttribute("normal");
  const uv: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if (Math.abs(normal.getY(i)) > 0.5) uv.push(x, z);
    else if (Math.abs(normal.getX(i)) > 0.5) uv.push(z, y);
    else uv.push(x, y);
  }
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/**
 * Геометрія даху в метрах світу. u — уздовж гребеня, v — поперек;
 * place переводить (u, y, v) у (x, y, z).
 */
function roofGeometry(roof: Roof, rooms: Room[], H: number) {
  const b = roofBase(rooms);
  const o = roof.overhang / 100;
  const [u0, u1, v0, v1] = b.alongX
    ? [b.minX / 100, b.maxX / 100, b.minY / 100, b.maxY / 100]
    : [b.minY / 100, b.maxY / 100, b.minX / 100, b.maxX / 100];
  const place = (u: number, y: number, v: number) =>
    b.alongX ? [u, y, v] : [v, y, u];

  if (roof.kind === "flat") {
    const g = new THREE.BoxGeometry(
      u1 - u0 + 2 * o,
      FLAT_THICKNESS,
      v1 - v0 + 2 * o,
    );
    if (!b.alongX) g.rotateY(Math.PI / 2);
    const [x, , z] = place((u0 + u1) / 2, 0, (v0 + v1) / 2);
    g.translate(x, H + FLAT_THICKNESS / 2, z);
    return { cover: worldUv(g), gables: null };
  }

  const r = ridgeHeight(roof, rooms);
  const vc = (v0 + v1) / 2;
  const drop = o * Math.tan((roof.pitch * Math.PI) / 180);
  const eave = H - drop;
  const slopeLen = Math.hypot(vc - v0 + o, r + drop);
  const positions: number[] = [];
  const uvs: number[] = [];
  // Два схили: від карниза до гребеня.
  for (const [edge, out] of [
    [v0 - o, -1],
    [v1 + o, 1],
  ]) {
    const quad = [
      [u0 - o, eave, edge, 0, 0],
      [u1 + o, eave, edge, u1 - u0 + 2 * o, 0],
      [u1 + o, H + r, vc, u1 - u0 + 2 * o, slopeLen],
      [u0 - o, H + r, vc, 0, slopeLen],
    ];
    const order = out < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of order) {
      const [u, y, v, tu, tv] = quad[i];
      positions.push(...place(u, y, v));
      uvs.push(tu, tv);
    }
  }
  const cover = new THREE.BufferGeometry();
  cover.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  cover.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  cover.computeVertexNormals();

  // Фронтони закривають горище з торців.
  const tri: number[] = [];
  for (const u of [u0, u1])
    tri.push(...place(u, H, v0), ...place(u, H, v1), ...place(u, H + r, vc));
  const gables = new THREE.BufferGeometry();
  gables.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3));
  gables.computeVertexNormals();
  return { cover, gables };
}

export function RoofView() {
  const roof = useRoomStore((s) => s.roof);
  const show = useRoomStore((s) => s.showRoof);
  const rooms = useRoomStore((s) => s.rooms);
  const top = useRoomStore(
    (s) => s.floors[s.floors.length - 1].id === s.activeFloorId,
  );
  const visible = !!roof && show && top && rooms.length > 0;
  const H = floorHeight(rooms);
  const shape = useMemo(
    () => (visible ? roofGeometry(roof, rooms, H) : null),
    [visible, roof, rooms, H],
  );
  useEffect(
    () => () => {
      shape?.cover.dispose();
      shape?.gables?.dispose();
    },
    [shape],
  );
  if (!shape || !roof) return null;
  const pattern = findMaterial(roof.materialId)?.pattern ?? "plain";
  return (
    <group>
      <mesh geometry={shape.cover} raycast={noRaycast} receiveShadow>
        <meshStandardMaterial
          map={surfaceTexture(pattern, roof.color)}
          roughness={0.8}
          side={THREE.DoubleSide}
        />
      </mesh>
      {shape.gables && (
        <mesh geometry={shape.gables} raycast={noRaycast} receiveShadow>
          <meshStandardMaterial color={GABLE_COLOR} roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
