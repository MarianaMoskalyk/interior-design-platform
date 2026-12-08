import { api } from "../api/client";
import { archShapeOf } from "../editor/arch";
import {
  MATERIALS,
  OBJECTS,
  OPENINGS,
  isOpeningCategory,
} from "../editor/catalogData";
import type { CatalogItem, Material } from "../editor/catalogData";
import type { Pattern } from "./textures";
import { uploadedId } from "../editor/uploadedModels";

export const PATTERNS: Pattern[] = [
  "planks",
  "parquet",
  "tile",
  "carpet",
  "concrete",
  "plain",
  "wallpaper",
];

/** procedural://planks?colors=c9a479,a77f58 → малюнок і кольори. */
export function parseTexture(url: string | null) {
  const m = /^procedural:\/\/(\w+)\?colors=([0-9a-f,]+)$/i.exec(url ?? "");
  const pattern = PATTERNS.find((p) => p === m?.[1]) ?? "plain";
  const colors = (m?.[2] ?? "")
    .split(",")
    .filter((c) => c.length === 6)
    .map((c) => `#${c}`);
  return { pattern, colors: colors.length ? colors : ["#cccccc"] };
}

/** procedural://sofa → sofa; інакше null. */
export const parseModel = (url: string | null | undefined) =>
  /^procedural:\/\/([\w-]+)$/.exec(url ?? "")?.[1] ?? null;

type ApiMaterial = Omit<Material, "pattern" | "colors"> & {
  texture_url: string | null;
};

const isOpening = (i: CatalogItem) => isOpeningCategory(i.category);

// Вбудований каталог працює, поки сервер не відповів. Редактор показуємо
// після завантаження, тому підписка на зміни не потрібна.
export const catalog = {
  objects: OBJECTS,
  openings: OPENINGS,
  materials: MATERIALS,
};

/** Яку модель малювати. Порожній рядок — проста коробка. */
export function modelOf(itemId: string): string {
  const item =
    catalog.objects.find((o) => o.id === itemId) ??
    catalog.openings.find((o) => o.id === itemId);
  // Вбудовані предмети й видалені з каталогу малюємо за їхнім id.
  if (item?.model_url === undefined) return itemId;
  const uploaded = uploadedId(item.model_url);
  return uploaded ? `upload:${uploaded}` : (parseModel(item.model_url) ?? "");
}

/** Моделі, які висять на стіні, а не стоять на підлозі. */
const WALL_MODELS = new Set([
  "painting",
  "curtains",
  "wall-lamp",
  "socket",
  "socket-double",
  "switch",
  "kitchen-wall",
  "boiler",
]);
export const isWallItem = (itemId: string) => WALL_MODELS.has(modelOf(itemId));
/** Висота центру від підлоги, см: так ці речі вішають зазвичай. */
const MOUNT_CENTER: Record<string, number> = {
  socket: 30,
  "socket-double": 30,
  switch: 90,
  "kitchen-wall": 180, // низ шафи на 145 см, над фартухом
  boiler: 165,
};
export const mountCenterOf = (itemId: string): number | undefined => MOUNT_CENTER[modelOf(itemId)];
const ELECTRIC = new Set(["socket", "socket-double", "switch"]);
/** Розетка чи вимикач: їх показує план електрики. */
export const isElectric = (itemId: string) => ELECTRIC.has(modelOf(itemId));
export const isCurtains = (itemId: string) => modelOf(itemId) === "curtains";
/** Висить під стелею: висоту від підлоги задає сама кімната. */
export const isCeilingItem = (itemId: string) => modelOf(itemId) === "ceiling-lamp";
/** Форма верху отвору: арка, портал чи прямий. */
export const archOf = (itemId: string) => archShapeOf(modelOf(itemId));

/** Повертає false, якщо каталог недоступний і лишився попередній. */
export async function loadCatalog(): Promise<boolean> {
  try {
    const [items, materials] = await Promise.all([
      api<CatalogItem[]>("/catalog-items"),
      api<ApiMaterial[]>("/materials"),
    ]);
    const full = items.map((i) => ({
      ...i,
      group:
        OBJECTS.find((o) => o.id === parseModel(i.model_url))?.group ??
        (i.category === "decor" ? ("decor" as const) : undefined),
    }));
    catalog.objects = full.filter((i) => !isOpening(i));
    catalog.openings = full.filter(isOpening);
    catalog.materials = materials.map((m) => ({
      ...m,
      ...parseTexture(m.texture_url),
    }));
    return true;
  } catch {
    return false;
  }
}
