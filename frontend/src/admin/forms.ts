import {
  SURFACE_LABELS,
  UNIT_LABELS,
  isOpeningCategory,
} from "../editor/catalogData";
import type {
  CatalogCategory,
  CatalogItem,
  Material,
  MaterialUnit,
  SurfaceType,
} from "../editor/catalogData";
import { parseModel } from "../store/catalog";
import { uploadedId } from "../editor/uploadedModels";
import { archShapeOf } from "../editor/arch";
import type { Pattern } from "../store/textures";

// Поля форм зберігаємо текстом; числа перевіряємо перед надсиланням.
export interface ItemForm {
  name: string;
  category: CatalogCategory;
  width: string;
  depth: string;
  height: string;
  /** Порожньо — проста коробка. */
  model: string;
  /** Завантажена модель model://…; порожньо — вбудована з model. */
  upload: string;
  /** Фото data:image/…; порожньо — картинка з 3D-моделі. */
  photo: string;
}

export interface MaterialForm {
  name: string;
  surface: SurfaceType;
  unit: MaterialUnit;
  coverage: string;
  /** Порожньо — ціну не задано. */
  price: string;
  pattern: Pattern;
  colors: string[];
}

export type Errors<T> = Partial<Record<keyof T, string>>;
export type Parsed<T> =
  | { body: object; errors: null }
  | { body: null; errors: Errors<T> };

export const CATEGORY_LABELS: Record<CatalogCategory, string> = {
  furniture: "Меблі",
  decor: "Декор",
  door: "Двері",
  window: "Вікна",
  opening: "Отвори",
};
export const PATTERN_LABELS: Record<Pattern, string> = {
  plain: "Однотонна",
  planks: "Дошки",
  parquet: "Паркет",
  tile: "Плитка",
  carpet: "Килим",
  wallpaper: "Шпалери",
  concrete: "Бетон",
};
export { SURFACE_LABELS, UNIT_LABELS };
export const COLORS_MAX = 8;

export const isOpening = isOpeningCategory;

const show = (n: number) => String(n).replace(".", ",");

/** Число з комою чи крапкою або null. */
export function parseNumber(text: string, digits: number) {
  const t = text.trim().replace(",", ".");
  return new RegExp(`^\\d+(\\.\\d{1,${digits}})?$`).test(t) ? Number(t) : null;
}

export const newItem = (): ItemForm => ({
  name: "",
  category: "furniture",
  width: "",
  depth: "",
  height: "",
  model: "",
  upload: "",
  photo: "",
});

export const itemToForm = (i: CatalogItem): ItemForm => ({
  name: i.name,
  category: i.category,
  width: show(i.width),
  depth: show(i.depth),
  height: show(i.height),
  model: parseModel(i.model_url) ?? "",
  upload: uploadedId(i.model_url) ? i.model_url! : "",
  photo: i.icon_url ?? "",
});

export const newMaterial = (): MaterialForm => ({
  name: "",
  surface: "floor",
  unit: "m2",
  coverage: "",
  price: "",
  pattern: "plain",
  colors: ["#d8cfc2"],
});

export const materialToForm = (m: Material): MaterialForm => ({
  name: m.name,
  surface: m.surface_type,
  unit: m.unit,
  coverage: show(m.coverage_per_unit),
  price: m.price_per_unit === null ? "" : show(m.price_per_unit),
  pattern: m.pattern,
  colors: m.colors,
});

const hasErrors = (e: object) => Object.keys(e).length > 0;

export function parseItemForm(f: ItemForm): Parsed<ItemForm> {
  const errors: Errors<ItemForm> = {};
  if (!f.name.trim()) errors.name = "Введіть назву";
  const size = (key: "width" | "depth" | "height") => {
    const min = isOpening(f.category) && key !== "depth" ? 30 : 1;
    const n = parseNumber(f[key], 1);
    if (n === null || n < min || n > 1000) errors[key] = `Від ${min} до 1000`;
    return n;
  };
  const body = {
    name: f.name.trim(),
    category: f.category,
    width: size("width"),
    depth: size("depth"),
    height: size("height"),
    // Арки теж мають модель: вона задає форму верху отвору.
    model_url: isOpening(f.category)
      ? archShapeOf(f.model) === "flat"
        ? null
        : `procedural://${f.model}`
      : f.upload || (f.model ? `procedural://${f.model}` : null),
    icon_url: f.photo || null,
  };
  return hasErrors(errors) ? { body: null, errors } : { body, errors: null };
}

export function parseMaterialForm(f: MaterialForm): Parsed<MaterialForm> {
  const errors: Errors<MaterialForm> = {};
  if (!f.name.trim()) errors.name = "Введіть назву";
  // Плінтус купують планками, а штуки інших поверхонь не мають сенсу.
  if ((f.surface === "baseboard") !== (f.unit === "piece"))
    errors.unit =
      f.surface === "baseboard" ? "Плінтус продається штуками" : "Лише для плінтуса";
  const coverage = f.unit === "m2" ? 1 : parseNumber(f.coverage, 2);
  if (coverage === null || coverage < 0.01 || coverage > 10_000)
    errors.coverage = "Від 0,01 до 10 000";
  const price = f.price.trim() ? parseNumber(f.price, 2) : null;
  if (f.price.trim() && (price === null || price > 1_000_000))
    errors.price = "Від 0 до 1 000 000";
  const body = {
    name: f.name.trim(),
    surface_type: f.surface,
    unit: f.unit,
    coverage_per_unit: coverage,
    price_per_unit: price,
    texture_url: `procedural://${f.pattern}?colors=${f.colors
      .map((c) => c.slice(1))
      .join(",")}`,
  };
  return hasErrors(errors) ? { body: null, errors } : { body, errors: null };
}
