// Вартість роботи майстрів: ставка за вид роботи × коефіцієнт регіону.
// Ставки — орієнтовні середні по Україні, грн за м² (плінтус — за метр).
import type { SurfaceType } from "../editor/catalogData";
import type { Pattern } from "../store/textures";

export type RegionId = "kyiv" | "lviv" | "odesa" | "dnipro" | "kharkiv" | "city" | "town";

export const REGIONS: { id: RegionId; label: string; labor: number }[] = [
  { id: "kyiv", label: "Київ", labor: 1.3 },
  { id: "lviv", label: "Львів", labor: 1.15 },
  { id: "odesa", label: "Одеса", labor: 1.1 },
  { id: "dnipro", label: "Дніпро", labor: 1 },
  { id: "kharkiv", label: "Харків", labor: 0.95 },
  { id: "city", label: "Інший обласний центр", labor: 0.9 },
  { id: "town", label: "Місто чи село області", labor: 0.75 },
];

export const DEFAULT_REGION: RegionId = "city";

/** Налаштування цін проєкту. */
export interface Pricing {
  region: RegionId;
  /** Чи додавати роботу до кошторису. */
  labor: boolean;
}

export const DEFAULT_PRICING: Pricing = { region: DEFAULT_REGION, labor: false };

export const regionOf = (id: RegionId) => REGIONS.find((r) => r.id === id) ?? REGIONS[5];

/** Ставки: спершу за візерунком матеріалу, інакше — за поверхнею. */
const RATES: Partial<Record<SurfaceType, Partial<Record<Pattern | "any", number>>>> = {
  floor: { planks: 200, parquet: 450, tile: 650, carpet: 150, concrete: 900, any: 250 },
  wall: { plain: 140, wallpaper: 170, tile: 700, any: 160 },
  tile: { any: 700 },
  ceiling: { plain: 160, tile: 220, any: 180 },
  baseboard: { any: 90 },
  primer: { any: 25 },
  putty: { any: 160 },
  roof: { any: 380 },
};

/** Фарбу, ґрунтовку й шпаклівку рахують за кожен шар. */
const PER_COAT = new Set<SurfaceType>(["primer", "putty"]);

export function laborRate(surface: SurfaceType, pattern: Pattern | undefined) {
  const rates = RATES[surface];
  if (!rates) return 0;
  return (pattern && rates[pattern]) ?? rates.any ?? 0;
}

/** Вартість роботи для площі; фарбу — за кожен шар понад перший удвічі дешевше. */
export function laborCost(
  surface: SurfaceType,
  pattern: Pattern | undefined,
  area: number,
  coats: number,
  region: RegionId,
) {
  const rate = laborRate(surface, pattern) * regionOf(region).labor;
  const layers = PER_COAT.has(surface)
    ? coats
    : pattern === "plain" && (surface === "wall" || surface === "ceiling")
      ? 1 + (coats - 1) * 0.5
      : 1;
  return Math.round(area * rate * layers * 100) / 100;
}

const isRegion = (v: unknown): v is RegionId => REGIONS.some((r) => r.id === v);

/** Перевіряє збережене; зіпсоване — типове. */
export function parsePricing(raw: unknown): Pricing {
  if (typeof raw !== "object" || raw === null) return DEFAULT_PRICING;
  const r = raw as { region?: unknown; labor?: unknown };
  return {
    region: isRegion(r.region) ? r.region : DEFAULT_REGION,
    labor: r.labor === true,
  };
}
