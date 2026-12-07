import { ROOF_ID } from "../api/projectData";
import type { SavedScene } from "../api/projectData";
import { SURFACES, round2 } from "../calc/estimate";
import type { Strips, Surface } from "../calc/estimate";
import { SURFACE_LABELS, UNIT_LABELS } from "../editor/catalogData";
import type { SurfaceType } from "../editor/catalogData";
import { estimateScene, findMaterial, priceOf, workOf } from "../editor/useEstimate";
import { DEFAULT_PRICING, laborCost, regionOf } from "../calc/labor";
import type { Pricing } from "../calc/labor";
import type { Pattern } from "../store/textures";
import type { Room } from "../store/roomStore";

// Дані сторінки «Кошторис». Формули — у calc/estimate.ts.
export interface MaterialRow {
  roomId: string;
  room: string;
  surface: SurfaceType;
  /** null — матеріал не вибрано. */
  material: string | null;
  unit: string;
  /** Що саме обробляють: «уся поверхня», «стіни 1, 3», «ділянка». */
  scope: string;
  coats: number;
  area: number;
  areaWithReserve: number;
  quantity: number | null;
  price: number | null;
  ownPrice: boolean;
  cost: number | null;
  /** Шпалери в рулонах: скільки смуг і якої довжини. */
  strips?: Strips;
  /** Робота майстрів, грн; null — роботу не рахуємо або матеріал не вибрано. */
  labor: number | null;
}

export interface ItemRow {
  name: string;
  /** Сантиметри; для дверей, вікон і отворів depth — null. */
  width: number;
  depth: number | null;
  height: number;
  count: number;
}

export interface EstimateList {
  /** Кімнати з їхніми матеріалами. */
  rooms: { id: string; name: string; area: number; total: number }[];
  materials: MaterialRow[];
  items: ItemRow[];
  openings: ItemRow[];
  openingsArea: number;
  /** Матеріали. */
  total: number;
  /** Робота; null — не рахуємо. */
  labor: number | null;
  /** Матеріали й робота разом. */
  grandTotal: number;
  /** Регіон, за яким пораховано роботу. */
  region: string | null;
  hasUnknownCost: boolean;
  hasMissing: boolean;
}

/** Однакові предмети одного розміру — один рядок. */
function group(rows: Omit<ItemRow, "count">[]): ItemRow[] {
  const found = new Map<string, ItemRow>();
  for (const r of rows) {
    const key = JSON.stringify([r.name, r.width, r.depth, r.height]);
    const old = found.get(key);
    if (old) old.count++;
    else found.set(key, { ...r, count: 1 });
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "uk"));
}

/** Яку частину поверхні обробляють, словами. */
export function scopeLabel(room: Room, surface: Surface) {
  const { walls, area } = workOf(room, surface);
  if (area !== null) return "ділянка";
  if (walls !== null)
    return walls.length === 1
      ? `стіна ${walls[0] + 1}`
      : `стіни ${[...walls].sort((a, b) => a - b).map((w) => w + 1).join(", ")}`;
  if (surface === "primer" || surface === "putty") return "стіни й стеля";
  return "уся поверхня";
}

export function buildEstimate(scene: SavedScene, pricing: Pricing = DEFAULT_PRICING): EstimateList {
  const estimate = estimateScene(scene);
  const work = (surface: SurfaceType, pattern: Pattern | undefined, area: number, coats: number, chosen: boolean) =>
    pricing.labor && chosen ? laborCost(surface, pattern, area, coats, pricing.region) : null;
  // Кімнати з однаковими назвами на різних поверхах розрізняємо поверхом.
  const many = scene.floors.length > 1;
  const nameOf = (room: Room) => {
    const floor = scene.floors.find((f) => f.id === room.floor);
    return many && floor ? `${room.name} (${floor.name})` : room.name;
  };
  const materials: MaterialRow[] = estimate.rooms.flatMap(({ room, estimate: rows }) =>
    SURFACES.filter(
      (s) =>
        rows.surfaces[s].included &&
        // Плінтус без матеріалу в кошторис не потрапляє.
        (s !== "baseboard" || room.surfaces.baseboard.materialId !== null),
    ).map((surface) => {
      const chosen = room.surfaces[surface];
      const m = findMaterial(chosen.materialId);
      const e = rows.surfaces[surface];
      return {
        labor: work(surface, m?.pattern, e.area, e.coats, m !== null),
        roomId: room.id,
        room: nameOf(room),
        surface,
        material: m?.name ?? null,
        unit: m ? UNIT_LABELS[m.unit] : "",
        scope: scopeLabel(room, surface),
        coats: e.coats,
        area: e.area,
        areaWithReserve: e.areaWithReserve,
        quantity: e.quantity,
        price: m ? priceOf(chosen) : null,
        ownPrice: m !== null && chosen.customPrice !== null,
        cost: e.cost,
        ...(e.strips && { strips: e.strips }),
      };
    }),
  );
  // Дах — окремий рядок, як ще одна «кімната».
  const roof = scene.roof;
  const cover = estimate.roof;
  if (roof && cover) {
    const m = findMaterial(roof.materialId);
    materials.push({
      labor: work("roof", m?.pattern, cover.area, 1, m !== null),
      roomId: ROOF_ID,
      room: "Дах",
      surface: "roof",
      material: m?.name ?? null,
      unit: m ? UNIT_LABELS[m.unit] : "",
      scope: roof.kind === "flat" ? "плаский дах" : `двосхилий, ${roof.pitch}°`,
      coats: 1,
      area: cover.area,
      areaWithReserve: cover.areaWithReserve,
      quantity: cover.quantity,
      price: m ? priceOf(roof) : null,
      ownPrice: m !== null && roof.customPrice !== null,
      cost: cover.cost,
    });
  }
  const laborTotal = pricing.labor
    ? round2(materials.reduce((n, m) => n + (m.labor ?? 0), 0))
    : null;
  const size = (o: { name: string; width: number; height: number }) => ({
    name: o.name,
    width: round2(o.width),
    height: round2(o.height),
  });
  return {
    rooms: estimate.rooms.map(({ room, estimate: e }) => ({
      id: room.id,
      name: nameOf(room),
      area: e.surfaces.floor.area,
      total: e.total,
    })).concat(
      cover
        ? [{ id: ROOF_ID, name: "Дах", area: cover.area, total: cover.cost ?? 0 }]
        : [],
    ),
    materials,
    items: group(
      scene.objects.map((o) => ({ ...size(o), depth: round2(o.depth) })),
    ),
    openings: group(scene.openings.map((o) => ({ ...size(o), depth: null }))),
    openingsArea: estimate.openingsArea,
    total: estimate.total,
    labor: laborTotal,
    grandTotal: round2(estimate.total + (laborTotal ?? 0)),
    region: pricing.labor ? regionOf(pricing.region).label : null,
    hasUnknownCost: estimate.hasUnknownCost,
    // Плінтус необов'язковий: без нього кошторис усе одно повний.
    hasMissing: materials.some(
      (m) => m.material === null && m.surface !== "baseboard",
    ),
  };
}

/** «стіни 1, 3, 2 шари»: звідки взялася кількість. */
export const workLabel = (m: Pick<MaterialRow, "scope" | "coats" | "strips">) =>
  m.strips && m.strips.count
    ? `${m.scope}, ${m.strips.count} смуг по ${String(m.strips.length / 100).replace(".", ",")} м${
        m.strips.rapport ? `, рапорт ${m.strips.rapport} см` : ""
      }`
    : m.coats > 1
      ? `${m.scope}, ${m.coats} шари`
      : m.scope;

export const totalLabel = (e: EstimateList) =>
  e.hasUnknownCost || e.hasMissing ? "Разом, неповна сума" : "Разом";

const number = (n: number | null) =>
  n === null ? "" : String(n).replace(".", ",");

function cell(text: string) {
  // Назву на кшталт «=1+1» Excel не має виконати як формулу.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Таблиця для Excel: крапка з комою й десяткова кома. */
export function toCsv(projectName: string, e: EstimateList): string {
  // Одну кімнату в кожному рядку не повторюємо.
  const many = e.rooms.length > 1;
  const withLabor = e.labor !== null;
  const rows: string[][] = [
    ["Проєкт", projectName],
    [],
    [...(many ? ["Кімната"] : []), "Поверхня", "Матеріал", "Що обробляють", "Шари", "Площа, м² (плінтус — м)", "Із запасом", "Кількість", "Одиниця", "Ціна, грн", "Вартість, грн", ...(withLabor ? ["Робота, грн"] : [])],
    ...e.materials.map((m) => [
      ...(many ? [m.room] : []),
      SURFACE_LABELS[m.surface],
      m.material ?? "Не вибрано",
      m.scope,
      number(m.coats),
      number(m.area),
      number(m.areaWithReserve),
      number(m.quantity),
      m.unit,
      number(m.price),
      number(m.cost),
      ...(withLabor ? [number(m.labor)] : []),
    ]),
    [totalLabel(e), ...(many ? [""] : []), "", "", "", "", "", "", "", "", number(e.total), ...(withLabor ? [number(e.labor)] : [])],
    ...(withLabor
      ? [[`Разом із роботою (${e.region})`, ...(many ? [""] : []), "", "", "", "", "", "", "", "", "", number(e.grandTotal)]]
      : []),
  ];
  const all = [...e.items, ...e.openings];
  if (all.length)
    rows.push(
      [],
      ["Предмет", "Ширина, см", "Глибина, см", "Висота, см", "Кількість"],
      ...all.map((i) => [i.name, number(i.width), number(i.depth), number(i.height), number(i.count)]),
    );
  // Мітка на початку потрібна Excel, щоб показати українські літери.
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

/** Назва файлу без символів, які забороняє Windows. */
export const fileName = (projectName: string) =>
  `Кошторис ${projectName.replace(/[\\/:*?"<>|]/g, " ").trim()}.csv`;
