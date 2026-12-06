import { useMemo } from "react";
import { estimateRoom, round2 } from "../calc/estimate";
import type { Estimate, MaterialPrice } from "../calc/estimate";
import { useRoomStore } from "../store/roomStore";
import type {
  Opening,
  Room,
  SceneSlice,
  SurfaceMaterial,
} from "../store/roomStore";
import { holesIn } from "./geometry";
import { catalog } from "../store/catalog";

export const findMaterial = (id: string | null) =>
  catalog.materials.find((m) => m.id === id) ?? null;

/** Ціна з урахуванням власної ціни користувача. */
export const priceOf = (s: SurfaceMaterial) =>
  s.customPrice ?? findMaterial(s.materialId)?.price_per_unit ?? null;

function toPrice(s: SurfaceMaterial): MaterialPrice | null {
  const m = findMaterial(s.materialId);
  return m && { coverage: m.coverage_per_unit, price: priceOf(s) };
}

/** Отвори кімнати: власні та пробиті із сусідніх. Розміри в см. */
function roomOpenings(room: Room, openings: Opening[], rooms: Room[]) {
  return room.points.flatMap((_, edge) =>
    holesIn(room, edge, openings, rooms).flatMap(({ opening, from, to }) => {
      const top = Math.min(room.height * 100, opening.sill + opening.height);
      const height = top - opening.sill;
      return height > 0
        ? [{ width: to - from, height, sill: opening.sill }]
        : [];
    }),
  );
}

export interface SceneEstimate {
  rooms: { room: Room; estimate: Estimate }[];
  openingsArea: number;
  total: number;
  hasUnknownCost: boolean;
}

/** Кожну кімнату рахуємо окремо, бо матеріали в них свої. */
export function estimateScene({
  rooms: all,
  openings,
}: Pick<SceneSlice, "rooms" | "openings">): SceneEstimate {
  const rooms = all.map((room) => ({
    room,
    estimate: estimateRoom(room, roomOpenings(room, openings, all), {
      floor: toPrice(room.surfaces.floor),
      wall: toPrice(room.surfaces.wall),
      ceiling: toPrice(room.surfaces.ceiling),
      baseboard: toPrice(room.surfaces.baseboard),
    }),
  }));
  const sum = (pick: (e: Estimate) => number) =>
    round2(rooms.reduce((n, r) => n + pick(r.estimate), 0));
  return {
    rooms,
    openingsArea: sum((e) => e.openingsArea),
    total: sum((e) => e.total),
    hasUnknownCost: rooms.some((r) => r.estimate.hasUnknownCost),
  };
}

/** Кошторис, що оновлюється одразу після зміни кімнат чи матеріалів. */
export function useEstimate() {
  const rooms = useRoomStore((s) => s.rooms);
  const openings = useRoomStore((s) => s.openings);
  return useMemo(() => estimateScene({ rooms, openings }), [rooms, openings]);
}
