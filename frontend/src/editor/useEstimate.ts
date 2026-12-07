import { archArea } from "./arch";
import { useMemo } from "react";
import { SURFACES, estimateRoom, estimateSurface, isPrep, rollOf, round2 } from "../calc/estimate";
import type {
  Estimate,
  MaterialPrice,
  Surface,
  SurfaceEstimate,
  SurfaceWork,
} from "../calc/estimate";
import { roofArea } from "../calc/roof";
import type { Floor } from "../store/floors";
import { useRoomStore } from "../store/roomStore";
import { useBuilding } from "../store/useBuilding";
import type { Opening, Room, Roof, SurfaceMaterial } from "../store/roomStore";
import { holesIn } from "./geometry";
import { archOf, catalog } from "../store/catalog";

export const findMaterial = (id: string | null) =>
  catalog.materials.find((m) => m.id === id) ?? null;

/** Ціна з урахуванням власної ціни користувача. */
type Chosen = Pick<SurfaceMaterial, "materialId" | "customPrice">;

export const priceOf = (s: Chosen) =>
  s.customPrice ?? findMaterial(s.materialId)?.price_per_unit ?? null;

function toPrice(s: Chosen): MaterialPrice | null {
  const m = findMaterial(s.materialId);
  return (
    m && {
      coverage: m.coverage_per_unit,
      price: priceOf(s),
      // Шпалери в рулонах рахуємо смугами.
      ...(m.unit === "roll" && { roll: rollOf(m.coverage_per_unit) }),
    }
  );
}

/** Отвори кімнати: власні та пробиті із сусідніх. Розміри в см. */
function roomOpenings(room: Room, openings: Opening[], rooms: Room[]) {
  return room.points.flatMap((_, edge) =>
    holesIn(room, edge, openings, rooms).flatMap(({ opening, from, to }) => {
      // Арка: рахуємо справжню площу отвору як прямокутник тієї ж ширини.
      const shape = archOf(opening.itemId);
      const tall = shape === "flat" ? opening.height : archArea(shape, opening.width, opening.height) / opening.width;
      const top = Math.min(room.height * 100, opening.sill + tall);
      const height = top - opening.sill;
      return height > 0
        ? [{ width: to - from, height, sill: opening.sill, edge }]
        : [];
    }),
  );
}

/**
 * Чи має сенс кілька шарів: фарбу, лак, ґрунтовку й шпаклівку наносять
 * шарами, а шпалери, плитку чи ламінат кладуть один раз.
 */
export function layered(surface: Surface, materialId: string | null) {
  return isPrep(surface) || findMaterial(materialId)?.unit === "liter";
}

/** Шари й ділянка, які справді йдуть у розрахунок. */
export function workOf(room: Room, surface: Surface): SurfaceWork {
  const { coats, walls, area, materialId, band, rapport } = room.surfaces[surface];
  return {
    coats: layered(surface, materialId) ? coats : 1,
    walls: surface === "wall" || surface === "tile" ? walls : null,
    area: surface === "baseboard" || isPrep(surface) ? null : area,
    ...(surface === "tile" && band && { band }),
    ...(surface === "wall" && rapport && { rapport }),
  };
}

export interface SceneEstimate {
  rooms: { room: Room; estimate: Estimate }[];
  /** Покрівля; null — даху немає. */
  roof: SurfaceEstimate | null;
  openingsArea: number;
  total: number;
  hasUnknownCost: boolean;
}

/** Кожну кімнату рахуємо окремо, бо матеріали в них свої. */
/** Кімнати верхнього поверху: над ними дах. */
export const topRooms = (rooms: Room[], floors?: Floor[]) =>
  floors && floors.length > 1
    ? rooms.filter((r) => r.floor === floors[floors.length - 1].id)
    : rooms;

export function estimateScene({
  rooms: all,
  openings,
  floors,
  roof = null,
}: {
  rooms: Room[];
  openings: Opening[];
  floors?: Floor[];
  roof?: Roof | null;
}): SceneEstimate {
  const rooms = all.map((room) => ({
    room,
    estimate: estimateRoom(
      room,
      roomOpenings(room, openings, all),
      Object.fromEntries(SURFACES.map((s) => [s, toPrice(room.surfaces[s])])),
      {
        renovation: room.renovation,
        surfaces: Object.fromEntries(SURFACES.map((s) => [s, workOf(room, s)])),
      },
    ),
  }));
  const sum = (pick: (e: Estimate) => number) =>
    round2(rooms.reduce((n, r) => n + pick(r.estimate), 0));
  const top = topRooms(all, floors);
  const cover =
    roof && top.length
      ? estimateSurface(roofArea(roof, top), toPrice(roof))
      : null;
  return {
    rooms,
    roof: cover,
    openingsArea: sum((e) => e.openingsArea),
    total: round2(sum((e) => e.total) + (cover?.cost ?? 0)),
    hasUnknownCost:
      rooms.some((r) => r.estimate.hasUnknownCost) ||
      (cover !== null && cover.quantity !== null && cover.cost === null),
  };
}

/** Кошторис, що оновлюється одразу після зміни кімнат чи матеріалів. */
export function useEstimate() {
  const { rooms, openings, floors } = useBuilding();
  const roof = useRoomStore((s) => s.roof);
  return useMemo(
    () => estimateScene({ rooms, openings, floors, roof }),
    [rooms, openings, floors, roof],
  );
}
