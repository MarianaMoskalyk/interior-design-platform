import { api } from "../api/client";
import { MATERIALS, OBJECTS, OPENINGS } from "../editor/catalogData";
import type { CatalogItem, Material } from "../editor/catalogData";
import type { Pattern } from "./textures";

const PATTERNS: Pattern[] = [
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

type ApiMaterial = Omit<Material, "pattern" | "colors"> & {
  texture_url: string | null;
};

const isOpening = (i: CatalogItem) =>
  i.category === "door" || i.category === "window";

// Вбудований каталог працює, поки сервер не відповів. Редактор показуємо
// після завантаження, тому підписка на зміни не потрібна.
export const catalog = {
  objects: OBJECTS,
  openings: OPENINGS,
  materials: MATERIALS,
};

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
        OBJECTS.find((o) => o.id === i.id)?.group ??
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
