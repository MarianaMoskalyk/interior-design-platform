import { rectangle } from "../editor/geometry";
import type { Opening, RoomShape, SceneObject } from "../editor/geometry";
import { roomsProblem } from "../editor/polygon";
import type { Point } from "../editor/polygon";
import { ROOM_MAX, ROOM_MIN } from "../editor/roomValidation";
import { DEFAULT_COATS, FINISHES, MAX_COATS, MAX_RAPPORT, SURFACES, TILE_BAND, isPrep } from "../calc/estimate";
import { catalog } from "../store/catalog";
import type { Band, FinishSurface, Surface } from "../calc/estimate";
import { FIRST_FLOOR, MAX_FLOORS, contentOf, mergeFloors } from "../store/floors";
import type { Building, Floor } from "../store/floors";
import type { Room, Roof, SceneSlice, SurfaceMaterial } from "../store/roomStore";
import { OVERHANG, PITCH } from "../calc/roof";
import type { RoofShape } from "../calc/roof";
import { MAX_SRC, OPACITY } from "../editor/underlay";
import type { Underlay } from "../editor/underlay";

/** Матеріал покрівлі зберігаємо як матеріал «кімнати» з цим id. */
export const ROOF_ID = "roof";

// Перетворення між станом редактора й даними API.
const NO_COLOR = "#eeeae3";
/** Колір плінтуса з'явився пізніше, у старих проєктах його немає. */
const BASEBOARD_COLOR = "#ffffff";
const TILE_COLOR = "#eef1f2";

/** Обсяг робіт у сцені; поля зі звичайними значеннями не пишемо. */
export interface SavedWork {
  renovation?: "new";
  surfaces?: Partial<
    Record<Surface, { coats?: number; walls?: number[]; area?: number; band?: Band; rapport?: number }>
  >;
}

function workOf(room: Room): SavedWork | undefined {
  const surfaces: NonNullable<SavedWork["surfaces"]> = {};
  for (const s of SURFACES) {
    const { coats, walls, area, band, rapport } = room.surfaces[s];
    const w = {
      ...(coats !== DEFAULT_COATS[s] && { coats }),
      ...(walls !== null && { walls }),
      ...(area !== null && { area }),
      ...(band && (band.from !== TILE_BAND.from || band.to !== TILE_BAND.to) && { band }),
      ...(rapport && { rapport }),
    };
    if (Object.keys(w).length) surfaces[s] = w;
  }
  const work: SavedWork = {
    ...(room.renovation === "new" && { renovation: "new" as const }),
    ...(Object.keys(surfaces).length && { surfaces }),
  };
  return Object.keys(work).length ? work : undefined;
}

export interface ProjectInput {
  name: string;
  /** Габарити плану сервер рахує сам. */
  scene_data: {
    version: 2;
    /** Поверхи знизу вгору; у старих проєктах їх немає — один поверх. */
    floors?: Floor[];
    /** Без поля — будинок без даху. */
    roof?: RoofShape & { color: string };
    /** Підкладки планів; без поля — немає жодної. */
    underlays?: Underlay[];
    rooms: (RoomShape & {
      /** Колір плитки на стінах додано пізніше, тому він необов'язковий. */
      colors: Record<Exclude<FinishSurface, "tile">, string> & { tile?: string };
      work?: SavedWork;
    })[];
    objects: SceneObject[];
    openings: Opening[];
  };
  materials: {
    room_id: string;
    surface_type: Surface | "roof";
    material_id: string;
    custom_price: number | null;
  }[];
}

/** Проєкт, як його віддає API; сцену перевіряє parseProject. */
export interface ProjectDto {
  id: string;
  name: string;
  updated_at: string;
  /** Покупки й бюджет; перевіряє estimate/shopping.ts. */
  shopping?: unknown;
  /** Етапи ремонту; перевіряє stages/stages.ts. */
  stages?: unknown;
  /** Регіон і робота; перевіряє calc/labor.ts. */
  pricing?: unknown;
}

/** Увесь будинок: кімнати й меблі позначені поверхом. */
export interface SavedScene extends Building<Room> {
  projectName: string;
  roof: Roof | null;
  underlays: Underlay[];
}

/** Стан редактора: поточний поверх окремо від решти. */
export interface EditorScene extends SceneSlice {
  projectName: string;
}

export function toInput(scene: SavedScene | EditorScene): ProjectInput {
  const s = "others" in scene ? mergeFloors(scene) : scene;
  return {
    name: scene.projectName,
    scene_data: {
      version: 2,
      floors: s.floors,
      rooms: s.rooms.map(({ surfaces, renovation: _r, ...room }, i) => ({
        ...room,
        work: workOf(s.rooms[i]),
        colors: {
          floor: surfaces.floor.color,
          wall: surfaces.wall.color,
          ceiling: surfaces.ceiling.color,
          baseboard: surfaces.baseboard.color,
          tile: surfaces.tile.color,
        },
      })),
      objects: s.objects,
      openings: s.openings,
      ...(scene.underlays.length > 0 && { underlays: scene.underlays }),
      ...(scene.roof && {
        roof: {
          kind: scene.roof.kind,
          pitch: scene.roof.pitch,
          overhang: scene.roof.overhang,
          color: scene.roof.color,
        },
      }),
    },
    materials: [
      ...(scene.roof?.materialId
        ? [
            {
              room_id: ROOF_ID,
              surface_type: "roof" as const,
              material_id: scene.roof.materialId,
              custom_price: scene.roof.customPrice,
            },
          ]
        : []),
      ...s.rooms.flatMap((room) =>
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
    ],
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;

/** Підкладки; пошкоджену чи з чужого поверху просто пропускаємо. */
function parseUnderlays(v: unknown, floors: { id: string }[]): Underlay[] {
  if (!Array.isArray(v)) return [];
  const out: Underlay[] = [];
  for (const u of v as unknown[]) {
    if (
      !isRecord(u) ||
      !isText(u.floor) ||
      !floors.some((f) => f.id === u.floor) ||
      out.some((x) => x.floor === u.floor) ||
      !isText(u.src) ||
      u.src.length > MAX_SRC ||
      !JPEG.test(u.src) ||
      !isNumber(u.x, -100_000, 100_000) ||
      !isNumber(u.y, -100_000, 100_000) ||
      !isNumber(u.width, 10, 100_000) ||
      !isNumber(u.height, 10, 100_000) ||
      !isNumber(u.opacity, OPACITY.min, OPACITY.max)
    )
      continue;
    out.push({
      floor: u.floor,
      src: u.src,
      x: u.x,
      y: u.y,
      width: u.width,
      height: u.height,
      opacity: u.opacity,
    });
  }
  return out;
}

/** Дах; undefined — даху немає, null — дані пошкоджено. */
function parseRoof(v: unknown): Roof | null | undefined {
  if (v === undefined) return undefined;
  if (
    !isRecord(v) ||
    (v.kind !== "flat" && v.kind !== "gable") ||
    !isNumber(v.pitch, PITCH.min, PITCH.max) ||
    !isNumber(v.overhang, OVERHANG.min, OVERHANG.max) ||
    !isText(v.color) ||
    !HEX.test(v.color)
  )
    return null;
  return {
    kind: v.kind,
    pitch: v.pitch,
    overhang: v.overhang,
    color: v.color,
    materialId: null,
    customPrice: null,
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
  (v.elevation === undefined || isNumber(v.elevation, 0, 2000)) &&
  (v.floor === undefined || isText(v.floor));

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
  const work = v.work === undefined ? {} : v.work;
  if (!isRecord(work)) return null;
  const saved = work.surfaces === undefined ? {} : work.surfaces;
  if (!isRecord(saved)) return null;
  const surfaces = {} as Record<Surface, SurfaceMaterial>;
  for (const surface of SURFACES) {
    const color =
      surface === "baseboard"
        ? (v.colors.baseboard ?? BASEBOARD_COLOR)
        : surface === "tile"
          ? (v.colors.tile ?? TILE_COLOR)
        : FINISHES.includes(surface as FinishSurface)
          ? v.colors[surface]
          : NO_COLOR; // у підготовки кольору немає: колір візьмемо з матеріалу
    if (!isText(color) || !/^#[0-9a-f]{6}$/i.test(color)) return null;
    const w = saved[surface] ?? {};
    if (!isRecord(w)) return null;
    const coats = w.coats ?? DEFAULT_COATS[surface];
    const walls = w.walls ?? null;
    const area = w.area ?? null;
    const band = w.band;
    const rapport = w.rapport;
    if (rapport !== undefined && !isNumber(rapport, 0, MAX_RAPPORT)) return null;
    if (
      band !== undefined &&
      !(isRecord(band) && isNumber(band.from, 0, 2000) && isNumber(band.to, 0, 2000) && band.to > band.from)
    )
      return null;
    if (
      !isNumber(coats, 1, MAX_COATS) ||
      !Number.isInteger(coats) ||
      !(walls === null || (Array.isArray(walls) && walls.every((e) => isNumber(e, 0)))) ||
      !(area === null || isNumber(area, 0.01, 100_000))
    )
      return null;
    surfaces[surface] = {
      materialId: null,
      color,
      customPrice: null,
      coats,
      walls: walls as number[] | null,
      area,
      ...(band && { band: { from: band.from as number, to: band.to as number } }),
      ...(typeof rapport === "number" && rapport > 0 && { rapport }),
    };
  }
  if (v.floor !== undefined && !isText(v.floor)) return null;
  const { id, name, height, points } = v;
  const renovation = work.renovation === "new" ? "new" : "refresh";
  return {
    id,
    name,
    height,
    points,
    surfaces,
    renovation,
    ...(v.floor !== undefined && { floor: v.floor }),
  };
}

const isFloor = (v: unknown): v is Floor =>
  isRecord(v) && isText(v.id) && isText(v.name);

/** Поверхи проєкту; null — список пошкоджено. */
function parseFloors(v: unknown): Floor[] | null {
  if (v === undefined) return [FIRST_FLOOR];
  if (
    !Array.isArray(v) ||
    v.length < 1 ||
    v.length > MAX_FLOORS ||
    !v.every(isFloor) ||
    new Set(v.map((f) => f.id)).size !== v.length
  )
    return null;
  return v.map(({ id, name }) => ({ id, name }));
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
  const floors = parseFloors(scene.floors);
  if (!floors) return null;
  const known = new Set(floors.map((f) => f.id));
  // Без позначки — перший поверх; далі всюди позначка є.
  const onFloor = <T extends { floor?: string }>(x: T): T | null => {
    const floor = x.floor ?? floors[0].id;
    return known.has(floor) ? { ...x, floor } : null;
  };
  const objects: SceneObject[] = [];
  for (const o of scene.objects) {
    const placed = onFloor(o);
    if (!placed) return null;
    objects.push(placed);
  }
  const { openings } = scene;
  const rooms: Room[] = [];
  for (const r of scene.rooms as unknown[]) {
    const parsed = parseRoom(r);
    const room = parsed && onFloor(parsed);
    if (!room) return null;
    rooms.push(room);
  }
  const building = { floors, rooms, objects, openings };
  // Кімнати не перетинаються лише в межах свого поверху.
  for (const f of floors) {
    const own = contentOf(building, f.id).rooms;
    if (own.length === 0 || roomsProblem(own)) return null;
  }
  const repeats = (list: { id: string }[]) =>
    new Set(list.map((x) => x.id)).size !== list.length;
  if (repeats(rooms) || repeats([...objects, ...openings])) return null;
  const roomOf = (id: unknown) => rooms.find((r) => r.id === id);
  if (openings.some((o) => !roomOf(o.roomId)?.points[o.edge])) return null;

  const roof = parseRoof(scene.roof);
  if (roof === null) return null;
  for (const m of raw.materials as unknown[]) {
    if (!isRecord(m) || !isText(m.material_id)) return null;
    if (m.room_id === ROOF_ID) {
      const price = m.custom_price;
      if (!roof || m.surface_type !== "roof" || !(price === null || isNumber(price, 0)))
        return null;
      roof.materialId = m.material_id;
      roof.customPrice = price;
      continue;
    }
    const room = roomOf(m.room_id);
    const surface = SURFACES.find((s) => s === m.surface_type);
    const price = m.custom_price;
    if (!room || !surface || !(price === null || isNumber(price, 0)))
      return null;
    room.surfaces[surface].materialId = m.material_id;
    room.surfaces[surface].customPrice = price;
    if (isPrep(surface))
      room.surfaces[surface].color =
        catalog.materials.find((x) => x.id === m.material_id)?.colors[0] ??
        NO_COLOR;
  }
  return {
    projectName: raw.name,
    floors,
    rooms,
    objects,
    openings,
    roof: roof ?? null,
    underlays: parseUnderlays(scene.underlays, floors),
  };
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
