// Дані для креслень: позначки прорізів, специфікація меблів і електроточки.
// Без React, тому легко перевірити тестами.
import type { Opening, RoomShape, SceneObject } from "../editor/geometry";
import { ownerRoom } from "../editor/geometry";
import { isCeilingItem, isElectric, modelOf } from "../store/catalog";

type NamedRoom = RoomShape & { id: string; name: string };

/** Літера позначки прорізу: Д — двері, В — вікно, П — прохід чи арка. */
const LETTER: Record<Opening["kind"], string> = { door: "Д", window: "В", opening: "П" };

export interface OpeningRow {
  id: string;
  mark: string;
  name: string;
  width: number;
  height: number;
  sill: number;
  room: string;
  wall: number;
}

/** Відомість прорізів поверху: двері, потім вікна, потім проходи. */
export function openingRows(openings: Opening[], rooms: NamedRoom[]): OpeningRow[] {
  const order: Opening["kind"][] = ["door", "window", "opening"];
  return order.flatMap((kind) =>
    openings
      .filter((o) => o.kind === kind)
      .map((o, i) => ({
        id: o.id,
        mark: `${LETTER[kind]}${i + 1}`,
        name: o.name,
        width: o.width,
        height: o.height,
        sill: o.sill,
        room: rooms.find((r) => r.id === o.roomId)?.name ?? "—",
        wall: o.edge + 1,
      })),
  );
}

export const isLamp = (o: Pick<SceneObject, "itemId">) =>
  isCeilingItem(o.itemId) || modelOf(o.itemId) === "wall-lamp";

/** Що показує план електрики: розетки, вимикачі й світильники. */
export const onElectricPlan = (o: Pick<SceneObject, "itemId">) =>
  isElectric(o.itemId) || isLamp(o);

export interface FurnitureRow {
  id: string;
  mark: number;
  name: string;
  size: string;
  room: string;
}

/** Специфікація меблів поверху: усе, крім електрики. */
export function furnitureRows(objects: SceneObject[], rooms: NamedRoom[]): FurnitureRow[] {
  return objects
    .filter((o) => !onElectricPlan(o))
    .map((o, i) => ({
      id: o.id,
      mark: i + 1,
      name: o.name,
      size: `${o.width} × ${o.depth} × ${o.height}`,
      room: rooms.length ? ownerRoom(rooms, o).name : "—",
    }));
}

export interface ElectricRow {
  room: string;
  sockets: number;
  doubles: number;
  switches: number;
  lamps: number;
}

/** Електроточки по кімнатах: скільки чого купити й вивести. */
export function electricRows(objects: SceneObject[], rooms: NamedRoom[]): ElectricRow[] {
  const rows = rooms.map((r) => ({ room: r.name, sockets: 0, doubles: 0, switches: 0, lamps: 0 }));
  for (const o of objects) {
    if (!onElectricPlan(o) || !rooms.length) continue;
    const row = rows[rooms.indexOf(ownerRoom(rooms, o))];
    const model = modelOf(o.itemId);
    if (model === "socket") row.sockets++;
    else if (model === "socket-double") row.doubles++;
    else if (model === "switch") row.switches++;
    else row.lamps++;
  }
  return rows.filter((r) => r.sockets + r.doubles + r.switches + r.lamps > 0);
}
