import * as THREE from "three";
import type { SavedScene } from "../api/projectData";
import { furnitureGeometry, openingGeometry } from "../editor/furnitureModels";
import { rotationToYaw, toWorld, wallAnchor } from "../editor/geometry";
import type { Wall } from "../editor/geometry";
import { findMaterial } from "../editor/useEstimate";
import { WALL_THICKNESS, wallGeometry } from "../editor/wallGeometry";
import { surfaceTexture } from "../store/textures";

// Зображення кімнати для картки: ті самі моделі, що й у редакторі.
const W = 480;
const H = 320;
const BACK_WALLS: Wall[] = ["north", "west"]; // решта закрила б кімнату

let shared: THREE.WebGLRenderer | null = null;

function renderer() {
  if (!shared) {
    shared = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    shared.setSize(W, H, false);
  }
  return shared;
}

export function renderRoom(room: SavedScene, scale = 1): string {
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
    const { dimensions: d, surfaces } = room;
    scene.add(new THREE.HemisphereLight("#ffffff", "#c9c2b8", 2.2));
    const sun = new THREE.DirectionalLight("#ffffff", 1.6);
    sun.position.set(3, 8, 5);
    scene.add(sun);

    const surface = (s: "floor" | "wall") =>
      own(
        new THREE.MeshStandardMaterial({
          map: surfaceTexture(
            findMaterial(surfaces[s].materialId)?.pattern ?? "plain",
            surfaces[s].color,
          ),
          roughness: 0.9,
        }),
      );
    const plane = own(new THREE.PlaneGeometry(d.length, d.width));
    const uv = plane.getAttribute("uv");
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * d.length, uv.getY(i) * d.width);
    const floor = new THREE.Mesh(plane, surface("floor"));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const wallMaterial = surface("wall");
    const shownOpenings = room.openings.filter((o) =>
      BACK_WALLS.includes(o.wall),
    );
    for (const wall of BACK_WALLS) {
      const g = own(wallGeometry(wall, shownOpenings, d));
      scene.add(new THREE.Mesh(g, wallMaterial));
    }

    const paint = own(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    );
    // Геометрії моделей спільні з редактором, тому їх не звільняємо.
    for (const o of room.objects) {
      const mesh = new THREE.Mesh(
        furnitureGeometry(o.itemId, o.width, o.depth, o.height),
        paint,
      );
      const [x, z] = toWorld(o.x, o.y, d);
      mesh.position.set(x, 0, z);
      mesh.rotation.y = rotationToYaw(o.rotation);
      scene.add(mesh);
    }
    for (const o of shownOpenings) {
      const a = wallAnchor(o.wall, o.offset, d);
      const [x, z] = toWorld(a.x, a.y, d);
      const group = new THREE.Group();
      group.position.set(x, o.sill / 100, z);
      group.rotation.y = rotationToYaw(a.rotation);
      const mesh = new THREE.Mesh(
        openingGeometry(o.kind, o.width, o.height, o.flip, WALL_THICKNESS),
        paint,
      );
      mesh.position.z = -WALL_THICKNESS / 2;
      group.add(mesh);
      scene.add(group);
    }

    // Камера захоплює всі кути кімнати незалежно від її пропорцій.
    const camera = new THREE.OrthographicCamera();
    camera.position.set(20, 20, 26);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const view = new THREE.Box3();
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        for (const y of [0, d.height])
          view.expandByPoint(
            new THREE.Vector3(
              (x * d.length) / 2,
              y,
              (z * d.width) / 2,
            ).applyMatrix4(camera.matrixWorldInverse),
          );
    const c = view.getCenter(new THREE.Vector3());
    const size = view.getSize(new THREE.Vector3());
    const half = (Math.max(size.x / W, size.y / H) * 1.12) / 2;
    camera.left = c.x - half * W;
    camera.right = c.x + half * W;
    camera.bottom = c.y - half * H;
    camera.top = c.y + half * H;
    camera.far = 200;
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
    return gl.domElement.toDataURL("image/webp", 0.85);
  } finally {
    owned.forEach((x) => x.dispose());
  }
}
