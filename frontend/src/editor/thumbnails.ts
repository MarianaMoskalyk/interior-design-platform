import { useEffect, useState } from "react";
import * as THREE from "three";
import { archOf, catalog } from "../store/catalog";
import { isOpeningCategory } from "./catalogData";
import { furnitureGeometry, openingGeometry } from "./furnitureModels";
import { useModelVersion } from "./uploadedModels";

// Зображення карток каталогу малюємо один раз із тих самих 3D-моделей.
let result: Record<string, string> | null = null;
let renderedFor: typeof catalog.objects | null = null;
let renderedVersion = -1;

function render(): Record<string, string> {
  const out: Record<string, string> = {};
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return out; // без WebGL лишаються значки
  }
  renderer.setSize(240, 180, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#ffffff", "#c9c2b8", 2.2));
  const sun = new THREE.DirectionalLight("#ffffff", 1.8);
  sun.position.set(2, 4, 5);
  scene.add(sun);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
  });
  const camera = new THREE.PerspectiveCamera(28, 240 / 180, 0.01, 100);

  for (const item of [...catalog.objects, ...catalog.openings]) {
    const geometry =
      isOpeningCategory(item.category)
        ? openingGeometry(item.category, item.width, item.height, false, 0.12, 0, archOf(item.id))
        : furnitureGeometry(item.id, item.width, item.depth, item.height);
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    const { center, radius } = geometry.boundingSphere!;
    const dir = new THREE.Vector3(0.65, 0.5, 1).normalize();
    camera.position.copy(center).addScaledVector(dir, radius * 4.2);
    camera.lookAt(center);
    renderer.render(scene, camera);
    out[item.id] = renderer.domElement.toDataURL("image/png");
    scene.remove(mesh);
  }
  material.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}

/** source — поточний catalog.objects: після його зміни малюємо наново. */
export function useThumbnails(source = catalog.objects) {
  const [thumbs, setThumbs] = useState(result ?? {});
  // Прийшла завантажена модель — картки малюємо заново.
  const version = useModelVersion((s) => s.version);
  useEffect(() => {
    const fresh = () =>
      result && renderedFor === source && renderedVersion === version;
    if (fresh()) return;
    // Даємо редактору спершу показатися.
    const timer = setTimeout(() => {
      if (!fresh()) {
        result = render();
        renderedFor = source;
        renderedVersion = version;
      }
      setThumbs(result!);
    }, 100);
    return () => clearTimeout(timer);
  }, [source, version]);
  // Фото від адміністратора важливіше за картинку з моделі.
  return withPhotos(thumbs, source);
}

const withPhotos = (thumbs: Record<string, string>, items: { id: string; icon_url?: string | null }[]) => {
  const photos = items.filter((i) => i.icon_url);
  if (!photos.length) return thumbs;
  const out = { ...thumbs };
  for (const i of photos) out[i.id] = i.icon_url!;
  return out;
};
