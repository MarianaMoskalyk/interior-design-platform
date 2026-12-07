import { SURFACE_LABELS } from "../editor/catalogData";
import { round2 } from "../calc/estimate";
import type { EstimateList, ItemRow } from "./estimateList";

/** Покупки проєкту, як їх зберігає сервер. */
export interface Shopping {
  /** Скільки готові витратити, грн; null — бюджет не задано. */
  budget: number | null;
  /** Ціна за штуку (для меблів, дверей і вікон) і позначка «куплено». */
  entries: Record<string, { price: number | null; bought: boolean }>;
}

export const EMPTY_SHOPPING: Shopping = { budget: null, entries: {} };

export type ShoppingKind = "material" | "item" | "opening";

export interface ShoppingRow {
  key: string;
  kind: ShoppingKind;
  title: string;
  /** Кімната й поверхня або розміри. */
  detail: string;
  /** «4 рулон», «2 шт.». */
  amount: string;
  /** Ціну матеріалу рахує кошторис, а ціну меблів вписує користувач. */
  editable: boolean;
  /** Ціна за штуку для меблів; null — не задано. */
  price: number | null;
  /** Сума рядка; null — ціна невідома. */
  cost: number | null;
  bought: boolean;
}

export interface ShoppingTotals {
  /** Сума всіх рядків з відомою ціною. */
  planned: number;
  bought: number;
  left: number;
  /** Скільки рядків без ціни: сума неповна. */
  unknown: number;
  budget: number | null;
  /** Скільки бракує до бюджету; від'ємне — запас. */
  over: number | null;
}

const size = (r: ItemRow) =>
  [r.width, r.depth, r.height]
    .filter((n) => n !== null)
    .map((n) => String(n).replace(".", ","))
    .join(" × ") + " см";

const itemKey = (kind: "i" | "o", r: ItemRow) =>
  `${kind}:${r.name}:${r.width}:${r.depth ?? ""}:${r.height}`;

/** Список покупок із кошторису: матеріали, меблі, двері й вікна. */
export function shoppingRows(e: EstimateList, saved: Shopping): ShoppingRow[] {
  const entry = (key: string) => saved.entries[key];
  const many = e.rooms.length > 1;
  const materials = e.materials
    .filter((m) => m.material !== null)
    .map<ShoppingRow>((m) => {
      const key = `m:${m.roomId}:${m.surface}`;
      return {
        key,
        kind: "material",
        title: m.material!,
        detail: many
          ? `${m.room}: ${SURFACE_LABELS[m.surface].toLocaleLowerCase("uk")}`
          : SURFACE_LABELS[m.surface],
        amount: m.quantity === null ? "—" : `${m.quantity} ${m.unit}`,
        editable: false,
        price: m.price,
        cost: m.cost,
        bought: entry(key)?.bought ?? false,
      };
    });
  const items = (kind: "item" | "opening", rows: ItemRow[]) =>
    rows.map<ShoppingRow>((r) => {
      const key = itemKey(kind === "item" ? "i" : "o", r);
      const price = entry(key)?.price ?? null;
      return {
        key,
        kind,
        title: r.name,
        detail: size(r),
        amount: `${r.count} шт.`,
        editable: true,
        price,
        cost: price === null ? null : round2(price * r.count),
        bought: entry(key)?.bought ?? false,
      };
    });
  return [...materials, ...items("item", e.items), ...items("opening", e.openings)];
}

export function shoppingTotals(rows: ShoppingRow[], budget: number | null): ShoppingTotals {
  let planned = 0;
  let bought = 0;
  let unknown = 0;
  for (const r of rows) {
    if (r.cost === null) {
      unknown++;
      continue;
    }
    planned += r.cost;
    if (r.bought) bought += r.cost;
  }
  planned = round2(planned);
  bought = round2(bought);
  return {
    planned,
    bought,
    left: round2(planned - bought),
    unknown,
    budget,
    over: budget === null ? null : round2(planned - budget),
  };
}

/** Новий стан після зміни рядка; порожні записи не зберігаємо. */
export function withEntry(
  s: Shopping,
  key: string,
  patch: Partial<{ price: number | null; bought: boolean }>,
): Shopping {
  const old = s.entries[key] ?? { price: null, bought: false };
  const next = { ...old, ...patch };
  const entries = { ...s.entries };
  if (next.price === null && !next.bought) delete entries[key];
  else entries[key] = next;
  return { ...s, entries };
}

/** Записи для рядків, яких уже немає в проєкті, викидаємо. */
export function pruned(s: Shopping, rows: ShoppingRow[]): Shopping {
  const keys = new Set(rows.map((r) => r.key));
  const entries = Object.fromEntries(
    Object.entries(s.entries).filter(([k]) => keys.has(k)),
  );
  return { ...s, entries };
}

/** Перевіряє покупки з сервера; зіпсоване замінює порожнім. */
export function parseShopping(raw: unknown): Shopping {
  if (typeof raw !== "object" || raw === null) return EMPTY_SHOPPING;
  const r = raw as { budget?: unknown; entries?: unknown };
  const budget = typeof r.budget === "number" && r.budget >= 0 ? r.budget : null;
  const entries: Shopping["entries"] = {};
  if (typeof r.entries === "object" && r.entries !== null)
    for (const [k, v] of Object.entries(r.entries as Record<string, unknown>)) {
      const e = v as { price?: unknown; bought?: unknown } | null;
      if (!e || typeof e.bought !== "boolean") continue;
      entries[k] = {
        price: typeof e.price === "number" && e.price >= 0 ? e.price : null,
        bought: e.bought,
      };
    }
  return { budget, entries };
}
