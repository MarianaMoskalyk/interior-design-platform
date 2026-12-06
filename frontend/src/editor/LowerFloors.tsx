import { useEffect, useMemo } from "react";
import { floorBases, floorHeight } from "../store/floors";
import { useRoomStore } from "../store/roomStore";
import type { Room } from "../store/roomStore";
import type { Opening } from "./geometry";
import { flatGeometry, wallGeometry } from "./wallGeometry";

// Поверхи нижче поточного: лише для огляду, без меблів і без вибору.
// Поточний поверх стоїть на нулі, тож нижні опущені на свою висоту.
const noRaycast = () => null;

function LowerRoom({
  room,
  rooms,
  openings,
  top,
}: {
  room: Room;
  rooms: Room[];
  openings: Opening[];
  /** Висота стін до низу наступного поверху, м. */
  top: number;
}) {
  const shell = useMemo(() => {
    // Стіни доходять до перекриття, щоб поверхи стояли без щілини.
    const tall = { ...room, height: top };
    const walls = room.points.map((_, edge) =>
      wallGeometry(tall, edge, openings, rooms),
    );
    return { walls, floor: flatGeometry(room.points, true) };
  }, [room, rooms, openings, top]);
  useEffect(
    () => () => {
      shell.walls.forEach((g) => g.dispose());
      shell.floor.dispose();
    },
    [shell],
  );
  return (
    <group>
      <mesh geometry={shell.floor} raycast={noRaycast} receiveShadow>
        <meshStandardMaterial color={room.surfaces.floor.color} roughness={0.9} />
      </mesh>
      {shell.walls.map((g, i) => (
        <mesh key={i} geometry={g} raycast={noRaycast} receiveShadow>
          <meshStandardMaterial color={room.surfaces.wall.color} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

export function LowerFloors() {
  const floors = useRoomStore((s) => s.floors);
  const activeId = useRoomStore((s) => s.activeFloorId);
  const others = useRoomStore((s) => s.others);
  const rooms = useRoomStore((s) => s.rooms);
  const at = floors.findIndex((f) => f.id === activeId);
  const bases = useMemo(
    () =>
      floorBases(floors, (id) =>
        floorHeight(id === activeId ? rooms : (others[id]?.rooms ?? [])),
      ),
    [floors, activeId, others, rooms],
  );
  if (at <= 0) return null;
  return floors.slice(0, at).map((f, i) => {
    const content = others[f.id];
    if (!content) return null;
    const base = bases[f.id] - bases[activeId];
    const top = bases[floors[i + 1].id] - bases[f.id];
    return (
      <group key={f.id} position={[0, base, 0]}>
        {content.rooms.map((r) => (
          <LowerRoom
            key={r.id}
            room={r}
            rooms={content.rooms}
            openings={content.openings}
            top={top}
          />
        ))}
      </group>
    );
  });
}
