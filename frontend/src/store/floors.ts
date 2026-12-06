import type { Opening, SceneObject } from "../editor/geometry";

// Поверхи будинку. Редактор працює з одним поверхом: його кімнати, меблі
// й прорізи лежать у звичних полях сховища, а решта поверхів — окремо.
// Так уся логіка редагування лишається такою, як для одного поверху.

export interface Floor {
  id: string;
  name: string;
}

export const MAX_FLOORS = 6;
/** Товщина перекриття між поверхами, м. */
export const SLAB = 0.2;
export const FIRST_FLOOR: Floor = { id: "floor-1", name: "Поверх 1" };

interface Tagged {
  floor?: string;
}

/** Вміст одного поверху. */
export interface FloorContent<R extends Tagged, O extends Tagged = SceneObject> {
  rooms: R[];
  objects: O[];
  openings: Opening[];
}

/** Усі поверхи разом: кімнати й меблі позначені своїм поверхом. */
export interface Building<R extends Tagged, O extends Tagged = SceneObject>
  extends FloorContent<R, O> {
  floors: Floor[];
}

/** Стан редактора: поточний поверх окремо, решта — в others. */
export interface FloorSlice<R extends Tagged, O extends Tagged = SceneObject>
  extends Building<R, O> {
  activeFloorId: string;
  others: Record<string, FloorContent<R, O>>;
}

const tag = <T extends Tagged>(list: T[], floor: string) =>
  list.every((x) => x.floor === floor)
    ? list
    : list.map((x) => (x.floor === floor ? x : { ...x, floor }));

/** Поверх елемента; у старих проєктах позначки немає — це перший поверх. */
export const floorOf = (x: Tagged, floors: Floor[]) => x.floor ?? floors[0].id;

/** Вміст поверху з будинку. Прорізи належать кімнатам поверху. */
export function contentOf<R extends Tagged & { id: string }, O extends Tagged>(
  b: Building<R, O>,
  floor: string,
): FloorContent<R, O> {
  const rooms = b.rooms.filter((r) => floorOf(r, b.floors) === floor);
  const ids = new Set(rooms.map((r) => r.id));
  return {
    rooms: tag(rooms, floor),
    objects: tag(
      b.objects.filter((o) => floorOf(o, b.floors) === floor),
      floor,
    ),
    openings: b.openings.filter((o) => ids.has(o.roomId)),
  };
}

/** Будинок → стан редактора з вибраним поверхом. */
export function splitBuilding<R extends Tagged & { id: string }, O extends Tagged>(
  b: Building<R, O>,
  active = b.floors[0].id,
): FloorSlice<R, O> {
  const others: Record<string, FloorContent<R, O>> = {};
  for (const f of b.floors) if (f.id !== active) others[f.id] = contentOf(b, f.id);
  return { floors: b.floors, activeFloorId: active, others, ...contentOf(b, active) };
}

/** Стан редактора → увесь будинок, поверхи знизу вгору. */
export function mergeFloors<R extends Tagged, O extends Tagged>(
  s: FloorSlice<R, O>,
): Building<R, O> {
  const parts = s.floors.map((f) => {
    const c =
      f.id === s.activeFloorId
        ? s
        : (s.others[f.id] ?? { rooms: [], objects: [], openings: [] });
    return {
      rooms: tag(c.rooms, f.id),
      objects: tag(c.objects, f.id),
      openings: c.openings,
    };
  });
  return {
    floors: s.floors,
    rooms: parts.flatMap((p) => p.rooms),
    objects: parts.flatMap((p) => p.objects),
    openings: parts.flatMap((p) => p.openings),
  };
}

/** Інший поверх стає поточним. */
export function switchFloor<R extends Tagged, O extends Tagged>(
  s: FloorSlice<R, O>,
  to: string,
): FloorSlice<R, O> {
  if (to === s.activeFloorId || !s.others[to]) return s;
  const { [to]: next, ...rest } = s.others;
  return {
    floors: s.floors,
    activeFloorId: to,
    others: {
      ...rest,
      [s.activeFloorId]: {
        rooms: s.rooms,
        objects: s.objects,
        openings: s.openings,
      },
    },
    ...next,
  };
}

/**
 * Висота низу кожного поверху, м: поверхи нижче разом із перекриттями.
 * Висоту поверху задає його найвища кімната.
 */
export function floorBases(
  floors: Floor[],
  heightOf: (floor: string) => number,
): Record<string, number> {
  const bases: Record<string, number> = {};
  let y = 0;
  for (const f of floors) {
    bases[f.id] = Math.round(y * 100) / 100;
    y += heightOf(f.id) + SLAB;
  }
  return bases;
}

/** Найвища кімната поверху; порожній поверх — звичайна висота. */
export const floorHeight = (rooms: { height: number }[]) =>
  rooms.length ? Math.max(...rooms.map((r) => r.height)) : 2.7;
