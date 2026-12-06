import { rectangle } from "../editor/geometry";
import type { Opening, RoomShape, SceneObject } from "../editor/geometry";
import { roomsProblem } from "../editor/polygon";
import type { Point } from "../editor/polygon";
import { ROOM_MAX, ROOM_MIN } from "../editor/roomValidation";
import type { Surface } from "../calc/estimate";
import type { Room, SceneSlice, SurfaceMaterial } from "../store/roomStore";

// Перетворення між станом редактора й даними API.
const SURFACES: Surface[] = ["floor", "wall", "ceiling", "baseboard"];
/** Колір плінтуса з'явився пізніше, у старих проєктах його немає. */
const BASEBOARD_COLOR = "#ffffff";

export interface ProjectInput {
  name: string;
  /** Габарити плану сервер рахує сам. */
  scene_data: {
    version: 2;
    rooms: (RoomShape & { colors: Record<Surface, string> })[];
    objects: SceneObject[];
    openings: Opening[];
  };
  materials: {
    room_id: string;
    surface_type: Surface;
    material_id: string;
    custom_price: number | null;
  }[];
}

/** Проєкт, як його віддає API; сцену перевіряє parseProject. */
export interface ProjectDto {
  id: string;
  name: string;
  updated_at: string;
}

export interface SavedScene extends SceneSlice {
  projectName: string;
}

export function toInput(s: SavedScene): ProjectInput {
  return {
    name: s.projectName,
    scene_data: {
      version: 2,
      rooms: s.rooms.map(({ surfaces, ...room }) => ({
        ...room,
        colors: {
          floor: surfaces.floor.color,
          wall: surfaces.wall.color,
          ceiling: surfaces.ceiling.color,
          baseboard: surfaces.baseboard.color,
        },
      })),
      objects: s.objects,
      openings: s.openings,
    },
    materials: s.rooms.flatMap((room) =>
      SURFACES.flatMap((surface_type) => {
        const { materialId, customPrice } = room.surfaces[surface_type];
        return materialId
          ? [
              {
                room_id: room.id,
                surface_type,
                material_id: materialId,
                custom_price: customPrice,
              },
            ]
          : [];
      }),
    ),
  };
}

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v !== "";
const isNumber = (v: unknown, min = -Infinity, max = Infinity): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const isSize = (v: unknown) => isNumber(v, 1, 2000);

const isObject = (v: unknown): v is SceneObject =>
  isRecord(v) &&
  isText(v.id) &&
  isText(v.itemId) &&
  isText(v.name) &&
  isNumber(v.x) &&
  isNumber(v.y) &&
  isNumber(v.rotation) &&
  isSize(v.width) &&
  isSize(v.depth) &&
  isSize(v.height) &&
  (v.elevation === undefined || isNumber(v.elevation, 0, 2000));

const isOpening = (v: unknown): v is Opening =>
  isRecord(v) &&
  isText(v.id) &&
  isText(v.itemId) &&
  isText(v.name) &&
  (v.kind === "door" || v.kind === "window" || v.kind === "opening") &&
  isText(v.roomId) &&
  isNumber(v.edge, 0) &&
  isNumber(v.offset) &&
  isSize(v.width) &&
  isSize(v.height) &&
  isNumber(v.sill, 0) &&
  typeof v.flip === "boolean";

const isPoint = (v: unknown): v is Point =>
  isRecord(v) && isNumber(v.x) && isNumber(v.y);

/** Кімната без матеріалів; їх додаємо окремо. */
function parseRoom(v: unknown): Room | null {
  if (
    !isRecord(v) ||
    !isText(v.id) ||
    !isText(v.name) ||
    !isNumber(v.height, ROOM_MIN, ROOM_MAX) ||
    !Array.isArray(v.points) ||
    !v.points.every(isPoint) ||
    !isRecord(v.colors)
  )
    return null;
  const surfaces = {} as Record<Surface, SurfaceMaterial>;
  for (const surface of SURFACES) {
    const color =
      surface === "baseboard"
        ? (v.colors.baseboard ?? BASEBOARD_COLOR)
        : v.colors[surface];
    if (!isText(color) || !/^#[0-9a-f]{6}$/i.test(color)) return null;
    surfaces[surface] = { materialId: null, color, customPrice: null };
  }
  const { id, name, height, points } = v;
  return { id, name, height, points, surfaces };
}

/** null — дані пошкоджено, відкривати такий проєкт не можна. */
export function parseProject(raw: unknown): SavedScene | null {
  if (!isRecord(raw) || !isRecord(raw.scene_data)) return null;
  const scene = raw.scene_data;
  if (
    !isText(raw.name) ||
    scene.version !== 2 ||
    !Array.isArray(scene.rooms) ||
    !Array.isArray(scene.objects) ||
    !scene.objects.every(isObject) ||
    !Array.isArray(scene.openings) ||
    !scene.openings.every(isOpening) ||
    !Array.isArray(raw.materials)
  )
    return null;
  const { objects, openings } = scene;
  const rooms: Room[] = [];
  for (const r of scene.rooms as unknown[]) {
    const room = parseRoom(r);
    if (!room) return null;
    rooms.push(room);
  }
  if (roomsProblem(rooms)) return null;
  const repeats = (list: { id: string }[]) =>
    new Set(list.map((x) => x.id)).size !== list.length;
  if (repeats(rooms) || repeats([...objects, ...openings])) return null;
  const roomOf = (id: unknown) => rooms.find((r) => r.id === id);
  if (openings.some((o) => !roomOf(o.roomId)?.points[o.edge])) return null;

  for (const m of raw.materials as unknown[]) {
    if (!isRecord(m) || !isText(m.material_id)) return null;
    const room = roomOf(m.room_id);
    const surface = SURFACES.find((s) => s === m.surface_type);
    const price = m.custom_price;
    if (!room || !surface || !(price === null || isNumber(price, 0)))
      return null;
    room.surfaces[surface].materialId = m.material_id;
    room.surfaces[surface].customPrice = price;
  }
  return { projectName: raw.name, rooms, objects, openings };
}

/** Порожня кімната з дверима для нового проєкту. */
export function emptyProject(): ProjectInput {
  const roomId = crypto.randomUUID();
  return {
    name: "Новий проєкт",
    scene_data: {
      version: 2,
      rooms: [
        {
          id: roomId,
          name: "Кімната 1",
          height: 2.7,
          points: rectangle(0, 0, 500, 400),
          colors: {
            floor: "#d8cfc2",
            wall: "#f1ece2",
            ceiling: "#fafafa",
            baseboard: BASEBOARD_COLOR,
          },
        },
      ],
      objects: [],
      openings: [
        {
          id: crypto.randomUUID(),
          itemId: "door-single",
          name: "Двері одинарні",
          kind: "door",
          roomId,
          edge: 2,
          offset: 250,
          width: 90,
          height: 210,
          sill: 0,
          flip: false,
        },
      ],
    },
    materials: [],
  };
}
