import { WALLS } from "../editor/geometry";
import type { Opening, SceneObject } from "../editor/geometry";
import { ROOM_MAX, ROOM_MIN } from "../editor/roomValidation";
import type { Surface } from "../calc/estimate";
import type { SceneSlice, SurfaceMaterial } from "../store/roomStore";

// Перетворення між станом редактора й даними API.
const SURFACES: Surface[] = ["floor", "wall", "ceiling"];

export interface ProjectInput {
  name: string;
  room_length: number;
  room_width: number;
  room_height: number;
  scene_data: {
    version: 1;
    objects: SceneObject[];
    openings: Opening[];
    colors: Record<Surface, string>;
  };
  materials: {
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
    room_length: s.dimensions.length,
    room_width: s.dimensions.width,
    room_height: s.dimensions.height,
    scene_data: {
      version: 1,
      objects: s.objects,
      openings: s.openings,
      colors: {
        floor: s.surfaces.floor.color,
        wall: s.surfaces.wall.color,
        ceiling: s.surfaces.ceiling.color,
      },
    },
    materials: SURFACES.flatMap((surface_type) => {
      const { materialId, customPrice } = s.surfaces[surface_type];
      return materialId
        ? [{ surface_type, material_id: materialId, custom_price: customPrice }]
        : [];
    }),
  };
}

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v !== "";
const isNumber = (v: unknown, min = -Infinity, max = Infinity): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const isSize = (v: unknown) => isNumber(v, 1, 2000);
const isRoomSize = (v: unknown): v is number => isNumber(v, ROOM_MIN, ROOM_MAX);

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
  isSize(v.height);

const isOpening = (v: unknown): v is Opening =>
  isRecord(v) &&
  isText(v.id) &&
  isText(v.itemId) &&
  isText(v.name) &&
  (v.kind === "door" || v.kind === "window") &&
  WALLS.some((w) => w === v.wall) &&
  isNumber(v.offset) &&
  isSize(v.width) &&
  isSize(v.height) &&
  isNumber(v.sill, 0) &&
  typeof v.flip === "boolean";

/** null — дані пошкоджено, відкривати такий проєкт не можна. */
export function parseProject(raw: unknown): SavedScene | null {
  if (!isRecord(raw) || !isRecord(raw.scene_data)) return null;
  const { room_length, room_width, room_height, scene_data: scene } = raw;
  if (
    !isText(raw.name) ||
    !isRoomSize(room_length) ||
    !isRoomSize(room_width) ||
    !isRoomSize(room_height) ||
    scene.version !== 1 ||
    !Array.isArray(scene.objects) ||
    !scene.objects.every(isObject) ||
    !Array.isArray(scene.openings) ||
    !scene.openings.every(isOpening) ||
    !isRecord(scene.colors) ||
    !Array.isArray(raw.materials)
  )
    return null;
  const { objects, openings, colors } = scene;
  const ids = [...objects, ...openings].map((o) => o.id);
  if (new Set(ids).size !== ids.length) return null;

  const surfaces = {} as Record<Surface, SurfaceMaterial>;
  for (const surface of SURFACES) {
    const color = colors[surface];
    if (!isText(color) || !/^#[0-9a-f]{6}$/i.test(color)) return null;
    surfaces[surface] = { materialId: null, color, customPrice: null };
  }
  for (const m of raw.materials as unknown[]) {
    if (!isRecord(m) || !isText(m.material_id)) return null;
    const surface = SURFACES.find((s) => s === m.surface_type);
    const price = m.custom_price;
    if (!surface || !(price === null || isNumber(price, 0))) return null;
    surfaces[surface].materialId = m.material_id;
    surfaces[surface].customPrice = price;
  }
  return {
    projectName: raw.name,
    dimensions: { length: room_length, width: room_width, height: room_height },
    objects,
    openings,
    surfaces,
  };
}

/** Порожня кімната з дверима для нового проєкту. */
export function emptyProject(): ProjectInput {
  return {
    name: "Новий проєкт",
    room_length: 5,
    room_width: 4,
    room_height: 2.7,
    scene_data: {
      version: 1,
      objects: [],
      openings: [
        {
          id: crypto.randomUUID(),
          itemId: "door-single",
          name: "Двері одинарні",
          kind: "door",
          wall: "south",
          offset: 250,
          width: 90,
          height: 210,
          sill: 0,
          flip: false,
        },
      ],
      colors: { floor: "#d8cfc2", wall: "#f1ece2", ceiling: "#fafafa" },
    },
    materials: [],
  };
}
