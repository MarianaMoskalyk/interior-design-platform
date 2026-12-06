import * as THREE from "three";
import type { SavedScene } from "../api/projectData";
import { contentOf } from "../store/floors";
import { furnitureGeometry, openingGeometry } from "../editor/furnitureModels";
import { rotationToYaw, toWorld, wallAnchor } from "../editor/geometry";
import { edgesOf } from "../editor/polygon";
import type { Room } from "../store/roomStore";
import { findMaterial } from "../editor/useEstimate";
import { WALL_THICKNESS, flatGeometry, wallGeometry } from "../editor/wallGeometry";
import { surfaceTexture } from "../store/textures";

// Зображення кімнати для картки: ті самі моделі, що й у редакторі.
const W = 480;
const H = 320;
const CAMERA = [20, 20, 26] as const;

/** Стіни, повернуті до камери; решта закрила б кімнату. */
const isShown = (room: Room, edge: number) => {
  const e = edgesOf(room.points)[edge];
  return e.nx * CAMERA[0] + e.ny * CAMERA[2] > 0;
};

let shared: THREE.WebGLRenderer | null = null;

function renderer() {
  if (!shared) {
    shared = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    shared.setSize(W, H, false);
  }
  return shared;
}

export function renderRoom(project: SavedScene, scale = 1): string {
  // scale 2 — для великого зображення на головній.
  const gl = renderer();
  gl.setPixelRatio(scale);
  const scene = new THREE.Scene();
  const owned: { dispose: () => void }[] = [];
  const own = <T extends { dispose: () => void }>(x: T) => {
    owned.push(x);
    return x;
  };
  try {
    // На мініатюрі — перший поверх.
    const { rooms, openings } = contentOf(project, project.floors[0].id);
    scene.add(new THREE.HemisphereLight("#ffffff", "#c9c2b8", 2.2));
    const sun = new THREE.DirectionalLight("#ffffff", 1.6);
    sun.position.set(3, 8, 5);
    scene.add(sun);

    for (const room of rooms) {
      const surface = (s: "floor" | "wall") =>
        own(
          new THREE.MeshStandardMaterial({
            map: surfaceTexture(
              findMaterial(room.surfaces[s].materialId)?.pattern ?? "plain",
              room.surfaces[s].color,
            ),
            roughness: 0.9,
          }),
        );
      const floor = own(flatGeometry(room.points, true));
      scene.add(new THREE.Mesh(floor, surface("floor")));
      const paint = surface("wall");
      room.points.forEach((_, edge) => {
        if (!isShown(room, edge)) return;
        const g = own(wallGeometry(room, edge, openings, rooms));
        scene.add(new THREE.Mesh(g, paint));
      });
    }

    const paint = own(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    );
    // Геометрії моделей спільні з редактором, тому їх не звільняємо.
    for (const o of project.objects) {
      const mesh = new THREE.Mesh(
        furnitureGeometry(o.itemId, o.width, o.depth, o.height),
        paint,
      );
      const [x, z] = toWorld(o.x, o.y);
      mesh.position.set(x, (o.elevation ?? 0) / 100, z);
      mesh.rotation.y = rotationToYaw(o.rotation);
      scene.add(mesh);
    }
    for (const o of openings) {
      const room = rooms.find((r) => r.id === o.roomId);
      if (!room || !isShown(room, o.edge)) continue;
      const a = wallAnchor(o, rooms);
      const [x, z] = toWorld(a.x, a.y);
      const group = new THREE.Group();
      group.position.set(x, o.sill / 100, z);
      group.rotation.y = rotationToYaw(a.rotation);
      const mesh = new THREE.Mesh(
        openingGeometry(o.kind, o.width, o.height, o.flip, WALL_THICKNESS, o.sill),
        paint,
      );
      mesh.position.z = -WALL_THICKNESS / 2;
      group.add(mesh);
      scene.add(group);
    }

    // Камера захоплює всі кути кімнати незалежно від її пропорцій.
    const camera = new THREE.OrthographicCamera();
    camera.position.set(...CAMERA);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const view = new THREE.Box3();
    for (const room of rooms)
      for (const p of room.points)
        for (const y of [0, room.height])
          view.expandByPoint(
            new THREE.Vector3(p.x / 100, y, p.y / 100).applyMatrix4(
              camera.matrixWorldInverse,
            ),
          );
    const c = view.getCenter(new THREE.Vector3());
    const size = view.getSize(new THREE.Vector3());
    const half = (Math.max(size.x / W, size.y / H) * 1.12) / 2;
    camera.left = c.x - half * W;
    camera.right = c.x + half * W;
    camera.bottom = c.y - half * H;
    camera.top = c.y + half * H;
    camera.near = -200;
    camera.far = 400;
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
    return gl.domElement.toDataURL("image/webp", 0.85);
  } finally {
    owned.forEach((x) => x.dispose());
  }
}
