import { useMemo } from "react";
import { mergeFloors } from "./floors";
import type { Building } from "./floors";
import { useRoomStore } from "./roomStore";
import type { Room } from "./roomStore";

/** Увесь будинок, усі поверхи разом; оновлюється разом зі сховищем. */
export function useBuilding(): Building<Room> {
  const floors = useRoomStore((s) => s.floors);
  const activeFloorId = useRoomStore((s) => s.activeFloorId);
  const others = useRoomStore((s) => s.others);
  const rooms = useRoomStore((s) => s.rooms);
  const objects = useRoomStore((s) => s.objects);
  const openings = useRoomStore((s) => s.openings);
  return useMemo(
    () => mergeFloors({ floors, activeFloorId, others, rooms, objects, openings }),
    [floors, activeFloorId, others, rooms, objects, openings],
  );
}
