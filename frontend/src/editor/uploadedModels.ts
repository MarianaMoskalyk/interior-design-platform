// Моделі .glb, які завантажив адміністратор. Сцена малює всі меблі однією
// геометрією з кольорами вершин, тож модель зводимо до такої самої:
// кольори матеріалів (і середній колір текстури) переходять у вершини.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { create } from "zustand";

const BASE = import.meta.env.VITE_API_URL ?? "/api";

/** model://<uuid> → uuid; інакше null. */
export const uploadedId = (url: string | null | undefined) =>
  /^model:\/\/([0-9a-f-]{36})$/.exec(url ?? "")?.[1] ?? null;

export const modelFileUrl = (id: string) =>
  `${BASE}/models/${encodeURIComponent(id)}`;

/** Лічильник завантажених моделей: сцена малює заново, коли він росте. */
export const useModelVersion = create<{ version: number }>(() => ({
  version: 0,
}));

/** Модель у коробці 1×1×1 м: низ на підлозі, центр на осі. */
const ready = new Map<string, THREE.BufferGeometry>();
const loading = new Set<string>();
const failed = new Set<string>();

/** Середній колір картинки текстури; null — не вдалося прочитати. */
function averageColor(image: CanvasImageSource | undefined) {
  if (!image) return null;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, 8, 8);
    const d = ctx.getImageData(0, 0, 8, 8).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    const n = d.length / 4;
    // Пікселі текстури — у sRGB, а кольори вершин — лінійні.
    return new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
  } catch {
    return null;
  }
}

function colorOf(material: THREE.Material | THREE.Material[]) {
  const m = (Array.isArray(material) ? material[0] : material) as
    | THREE.MeshStandardMaterial
    | undefined;
  const color = m?.color?.clone() ?? new THREE.Color("#b9b6cf");
  const tex = averageColor(m?.map?.image as CanvasImageSource | undefined);
  return tex ? color.multiply(tex) : color;
}

/** Сцена glTF → одна геометрія в коробці 1×1×1. Експортовано для тестів. */
export function flatten(root: THREE.Object3D): THREE.BufferGeometry | null {
  root.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    let g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", g.attributes.position);
    out.setAttribute("normal", g.attributes.normal);
    const n = g.attributes.position.count;
    const c = colorOf(mesh.material);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    out.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    parts.push(out);
  });
  if (!parts.length) return null;
  const merged = mergeGeometries(parts);
  if (!merged) return null;
  merged.computeBoundingBox();
  const box = merged.boundingBox!;
  const size = box.getSize(new THREE.Vector3());
  if (!(size.x > 0 && size.y > 0 && size.z > 0)) return null;
  const center = box.getCenter(new THREE.Vector3());
  merged.translate(-center.x, -box.min.y, -center.z);
  merged.scale(1 / size.x, 1 / size.y, 1 / size.z);
  return merged;
}

/** Розміри моделі в сантиметрах: так, як її зробили. */
export async function measureModel(file: ArrayBuffer) {
  const gltf = await new GLTFLoader().parseAsync(file, "");
  gltf.scene.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3());
  const cm = (v: number) => Math.round(v * 1000) / 10;
  return { width: cm(size.x), depth: cm(size.z), height: cm(size.y) };
}

/**
 * Геометрія моделі в коробці 1×1×1 або null, поки вантажиться чи якщо не
 * вдалося. Перший виклик починає завантаження.
 */
export function uploadedGeometry(id: string): THREE.BufferGeometry | null {
  const hit = ready.get(id);
  if (hit || loading.has(id) || failed.has(id)) return hit ?? null;
  loading.add(id);
  new GLTFLoader()
    .loadAsync(modelFileUrl(id))
    .then((gltf) => {
      const g = flatten(gltf.scene);
      if (g) ready.set(id, g);
      else failed.add(id);
    })
    .catch(() => failed.add(id))
    .finally(() => {
      loading.delete(id);
      useModelVersion.setState((s) => ({ version: s.version + 1 }));
    });
  return null;
}
