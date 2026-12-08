import type { Pattern } from "../store/textures";

// Вбудований каталог на випадок, коли сервер недоступний. Основний
// приходить із таблиць catalog_items і materials.
export type CatalogCategory = "furniture" | "door" | "window" | "decor" | "opening";
export type SurfaceType =
  | "floor"
  | "wall"
  /** Плитка на частині стін: фартух, стіни ванної до певної висоти. */
  | "tile"
  | "ceiling"
  | "baseboard"
  | "primer"
  | "putty"
  /** Покрівля даху. */
  | "roof";
export type MaterialUnit = "m2" | "roll" | "liter" | "pack" | "piece";

/** Двері, вікна й отвори стоять у стіні, а не на підлозі. */
export const isOpeningCategory = (c: CatalogCategory) =>
  c === "door" || c === "window" || c === "opening";

/** Розділ фільтра в панелі об'єктів; у БД не зберігається. */
export type ObjectGroup =
  | "sofas"
  | "chairs"
  | "tables"
  | "beds"
  | "storage"
  | "kitchen"
  | "bath"
  | "decor"
  | "electric";

export const GROUPS: { value: ObjectGroup | "all"; label: string }[] = [
  { value: "all", label: "Усі" },
  { value: "sofas", label: "Дивани" },
  { value: "chairs", label: "Крісла й стільці" },
  { value: "tables", label: "Столи" },
  { value: "beds", label: "Ліжка" },
  { value: "storage", label: "Шафи" },
  { value: "kitchen", label: "Кухня" },
  { value: "bath", label: "Ванна" },
  { value: "decor", label: "Декор" },
  { value: "electric", label: "Електрика" },
];

export interface CatalogItem {
  id: string;
  name: string;
  category: CatalogCategory;
  group?: ObjectGroup;
  /** Габарити в сантиметрах. */
  width: number;
  depth: number;
  height: number;
  model_url?: string | null;
  /** Фото предмета (data:image/…); null — картинку малюємо з 3D-моделі. */
  icon_url?: string | null;
}

export interface Material {
  id: string;
  name: string;
  surface_type: SurfaceType;
  unit: MaterialUnit;
  /** Скільки м² покриває одна одиниця; у плінтуса — довжина планки, м. */
  coverage_per_unit: number;
  /** null — ціну не задано, вартість «не визначено». */
  price_per_unit: number | null;
  pattern: Pattern;
  /** Варіанти текстури; перший — типовий. */
  colors: string[];
}

const object = (
  id: string,
  name: string,
  group: ObjectGroup,
  width: number,
  depth: number,
  height: number,
): CatalogItem => ({
  id,
  name,
  category: group === "decor" || group === "electric" ? "decor" : "furniture",
  group,
  width,
  depth,
  height,
});

export const OBJECTS: CatalogItem[] = [
  object("sofa", "Диван", "sofas", 180, 90, 80),
  object("armchair", "Крісло", "chairs", 75, 80, 85),
  object("coffee-table", "Журнальний стіл", "tables", 100, 50, 40),
  object("tv-stand", "Тумба під ТВ", "storage", 140, 40, 50),
  object("bed", "Ліжко", "beds", 160, 200, 60),
  object("wardrobe", "Шафа", "storage", 120, 60, 200),
  object("nightstand", "Приліжкова тумба", "storage", 45, 40, 50),
  object("dresser", "Комод", "storage", 100, 45, 85),
  object("dining-table", "Обідній стіл", "tables", 140, 80, 75),
  object("chair", "Стілець", "chairs", 45, 50, 90),
  object("kitchen", "Кухонний гарнітур", "kitchen", 240, 60, 90),
  object("bar-stool", "Барний стілець", "chairs", 40, 40, 105),
  object("bookshelf", "Книжкова полиця", "storage", 80, 30, 180),
  object("floor-lamp", "Торшер", "decor", 40, 40, 160),
  object("ceiling-lamp", "Люстра", "decor", 60, 60, 50),
  object("wall-lamp", "Бра", "decor", 25, 20, 30),
  object("plant", "Рослина", "decor", 50, 50, 120),
  object("rug", "Килим", "decor", 200, 140, 2),
  object("painting", "Картина", "decor", 90, 4, 60),
  object("curtains", "Штори", "decor", 200, 15, 250),
  object("kitchen-base", "Тумба кухонна", "kitchen", 60, 60, 85),
  object("kitchen-wall", "Шафа навісна", "kitchen", 60, 35, 70),
  object("kitchen-sink", "Мийка з тумбою", "kitchen", 80, 60, 85),
  object("stove", "Плита", "kitchen", 60, 60, 85),
  object("fridge", "Холодильник", "kitchen", 60, 65, 185),
  object("bathtub", "Ванна", "bath", 170, 75, 55),
  object("shower", "Душова кабіна", "bath", 90, 90, 210),
  object("toilet", "Унітаз", "bath", 38, 65, 75),
  object("washbasin", "Умивальник з тумбою", "bath", 60, 45, 85),
  object("washer", "Пральна машина", "bath", 60, 55, 85),
  object("boiler", "Бойлер", "bath", 45, 45, 80),
  object("socket", "Розетка", "electric", 8, 4, 8),
  object("socket-double", "Розетка подвійна", "electric", 15, 4, 8),
  object("switch", "Вимикач", "electric", 8, 4, 8),
];

export const OPENINGS: CatalogItem[] = [
  { id: "door-single", name: "Двері одинарні", category: "door", width: 90, depth: 10, height: 210 },
  { id: "door-double", name: "Двері подвійні", category: "door", width: 140, depth: 10, height: 210 },
  { id: "window-single", name: "Вікно", category: "window", width: 120, depth: 10, height: 140 },
  { id: "window-wide", name: "Вікно широке", category: "window", width: 180, depth: 10, height: 140 },
  { id: "opening-single", name: "Отвір у стіні", category: "opening", width: 90, depth: 10, height: 210 },
  { id: "opening-wide", name: "Широкий прохід", category: "opening", width: 160, depth: 10, height: 220 },
  { id: "arch-round", name: "Арка кругла", category: "opening", width: 100, depth: 10, height: 230 },
  { id: "arch-pointed", name: "Арка стрілчаста", category: "opening", width: 100, depth: 10, height: 240 },
  { id: "arch-portal", name: "Портал", category: "opening", width: 120, depth: 10, height: 220 },
];

const material = (
  id: string,
  name: string,
  surface_type: SurfaceType,
  unit: MaterialUnit,
  coverage_per_unit: number,
  price_per_unit: number | null,
  pattern: Pattern,
  colors: string[],
): Material => ({
  id,
  name,
  surface_type,
  unit,
  coverage_per_unit,
  price_per_unit,
  pattern,
  colors,
});

export const MATERIALS: Material[] = [
  material("laminate", "Ламінат", "floor", "pack", 2.2, 1190, "planks", ["#c9a479", "#a77f58", "#d8c4a6", "#8d8378"]),
  material("parquet", "Паркет дубовий", "floor", "m2", 1, 2200, "parquet", ["#b07f4f", "#8a5f3c", "#cfa776"]),
  material("floor-tile", "Керамограніт", "floor", "m2", 1, 720, "tile", ["#a9adb3", "#d8d4cc", "#6b6e75"]),
  material("carpet", "Ковролін", "floor", "m2", 1, 420, "carpet", ["#bfc3cb", "#b9a88f", "#8b93a8"]),
  material("microcement", "Мікроцемент", "floor", "m2", 1, null, "concrete", ["#b5b3ae", "#8f8e8b"]),
  material("wall-paint", "Фарба для стін", "wall", "liter", 10, 310, "plain", ["#f1ece2", "#ffffff", "#cfd8d2", "#d5cfe8", "#e9d3c4"]),
  material("wallpaper", "Шпалери флізелінові", "wall", "roll", 10, 480, "wallpaper", ["#d8cfe6", "#e6dccb", "#c8d6d0"]),
  material("wall-tile", "Плитка керамічна", "wall", "m2", 1, 540, "tile", ["#e4eaec", "#c3d3d6", "#e9dfd2"]),
  material("tile-wall", "Плитка настінна 20×30", "tile", "m2", 1, 480, "tile", ["#eef1f2", "#d9e4e8", "#efe6da"]),
  material("tile-metro", "Плитка «кабанчик» 10×20", "tile", "m2", 1, 620, "tile", ["#f7f7f5", "#cfd9d4", "#2f3a45"]),
  material("tile-mosaic", "Мозаїка скляна", "tile", "m2", 1, 1150, "tile", ["#7fb0c2", "#d6c8b4", "#9aa5a0"]),
  material("ceiling-paint", "Фарба для стелі", "ceiling", "liter", 10, 285, "plain", ["#fafafa", "#f3efe6"]),
  material("ceiling-panel", "Стельові плити", "ceiling", "pack", 2, 260, "tile", ["#f0f0f0", "#e5e2db"]),
  material("baseboard-mdf", "Плінтус МДФ", "baseboard", "piece", 2.4, 270, "plain", ["#ffffff", "#e9e4da", "#8a6a4c"]),
  material("baseboard-pvc", "Плінтус ПВХ", "baseboard", "piece", 2.5, 95, "plain", ["#f5f5f5", "#c9b08f", "#6f6a64"]),
  // Підготовка: покриття — на один шар.
  material("primer-deep", "Ґрунтовка глибокого проникнення", "primer", "liter", 10, 60, "plain", ["#e9e7e1"]),
  material("primer-contact", "Ґрунтовка адгезійна (бетонконтакт)", "primer", "liter", 4, 95, "plain", ["#efcdc6"]),
  material("putty-start", "Шпаклівка стартова, мішок 25 кг", "putty", "pack", 12, 330, "plain", ["#dcd9d2"]),
  material("putty-finish", "Шпаклівка фінішна, мішок 20 кг", "putty", "pack", 20, 430, "plain", ["#f4f3ef"]),
  material("roof-metal", "Металочерепиця", "roof", "m2", 1, 390, "tile", ["#7a2e2a", "#4a4f57", "#5b3a29"]),
  material("roof-shingle", "Бітумна черепиця, упаковка 3 м²", "roof", "pack", 3, 1050, "tile", ["#6b4b3a", "#3f4a55", "#7c3b33"]),
  material("roof-membrane", "Покрівельна мембрана ПВХ", "roof", "m2", 1, 290, "plain", ["#9aa0a6", "#d9dcdf"]),
];

export const UNIT_LABELS: Record<MaterialUnit, string> = {
  m2: "м²",
  roll: "рулон",
  liter: "л",
  pack: "уп.",
  piece: "шт.",
};

export const SURFACE_LABELS: Record<SurfaceType, string> = {
  floor: "Підлога",
  wall: "Стіни",
  tile: "Плитка на стінах",
  ceiling: "Стеля",
  baseboard: "Плінтус",
  primer: "Ґрунтовка",
  putty: "Шпаклівка",
  roof: "Покрівля",
};

/** Плінтус рахуємо в погонних метрах, решту поверхонь — у квадратних. */
export const MEASURE_LABELS: Record<SurfaceType, string> = {
  floor: "м²",
  wall: "м²",
  tile: "м²",
  ceiling: "м²",
  baseboard: "м",
  primer: "м²",
  putty: "м²",
  roof: "м²",
};
