import { useMemo } from "react";
import { estimateRoom } from "../calc/estimate";
import type { MaterialPrice, Surface } from "../calc/estimate";
import { useRoomStore } from "../store/roomStore";
import type { SurfaceMaterial } from "../store/roomStore";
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

/** Кошторис, що оновлюється одразу після зміни кімнати чи матеріалів. */
export function useEstimate() {
  const room = useRoomStore((s) => s.dimensions);
  const openings = useRoomStore((s) => s.openings);
  const surfaces = useRoomStore((s) => s.surfaces);
  return useMemo(() => {
    const prices: Record<Surface, MaterialPrice | null> = {
      floor: toPrice(surfaces.floor),
      wall: toPrice(surfaces.wall),
      ceiling: toPrice(surfaces.ceiling),
    };
    return estimateRoom(room, openings, prices);
  }, [room, openings, surfaces]);
}
