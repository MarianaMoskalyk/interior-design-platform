import { create } from "zustand";
import {
  findFreeSpot,
  holesIn,
  mountOnWall,
  nearestSpot,
  nearestWall,
  normalizeAngle,
  objectFits,
  ownerRoom,
  placeOpening,
  rectangle,
  snapAngle,
  snapOffset,
  snapPosition,
  wallAnchor,
} from "../editor/geometry";
import type {
  Opening,
  RoomShape,
  SceneObject,
  WallPlace,
} from "../editor/geometry";
import { edgeOf, innerPoint } from "../editor/polygon";
import type { Point } from "../editor/polygon";
import { draftLine, draftOutline, nextRoomName } from "../editor/drawWalls";
import { splitRoom } from "../editor/splitRoom";
import * as edit from "../editor/roomEdit";
import type { Edited, Layout } from "../editor/roomEdit";
import { DEFAULT_COATS, FULL_WORK } from "../calc/estimate";
import { FIRST_FLOOR, MAX_FLOORS, switchFloor } from "./floors";
import type { FloorSlice } from "./floors";
import type { Renovation, Surface, SurfaceWork } from "../calc/estimate";
import { OVERHANG, PITCH } from "../calc/roof";
import type { RoofShape } from "../calc/roof";
import type { Underlay } from "../editor/underlay";
import { OBJECTS, OPENINGS, isOpeningCategory } from "../editor/catalogData";
import { catalog, isCeilingItem, isCurtains, isWallItem, mountCenterOf } from "./catalog";
import type { CatalogItem } from "../editor/catalogData";

export type { Opening, SceneObject };
/** calibrate — дві точки для масштабу підкладки, underlay — рух підкладки. */
export type Tool = "select" | "move" | "rotate" | "measure" | "draw" | "calibrate" | "underlay";

export type LeftTab = "structures" | "objects" | "materials";

/** Матеріал поверхні та обсяг робіт: шари й ділянка. */
export interface SurfaceMaterial extends SurfaceWork {
  materialId: string | null;
  color: string;
  /** Ціна користувача; null — брати з каталогу. */
  customPrice: number | null;
}



const SILL_CM = 80; // типова висота підвіконня
const PICTURE_CENTER_CM = 150; // картини вішають центром на рівні очей
const CURTAIN_GAP_CM = 10; // від карниза до стелі
const CURTAIN_WIDER_CM = 40; // штори ширші за вікно
const NO_SPACE = "На стінах немає вільного місця для цього елемента";

export interface Room extends RoomShape {
  surfaces: Record<Surface, SurfaceMaterial>;
  renovation: Renovation;
}

/** Вибрана стіна або кут кімнати. */
export interface RoomPart {
  kind: "wall" | "corner";
  roomId: string;
  index: number;
}

/**
 * Частина стану, яку зберігаємо й можемо скасувати. rooms, objects і
 * openings — поточний поверх, решта поверхів — в others.
 */
export interface SceneSlice extends FloorSlice<Room> {
  /** Дах над верхнім поверхом; null — без даху. */
  roof: Roof | null;
  /** Підкладки планів, щонайбільше одна на поверх. */
  underlays: Underlay[];
}

/** Дах і його покрівля. */
export interface Roof extends RoofShape {
  materialId: string | null;
  color: string;
  customPrice: number | null;
}

export interface RoomStore extends SceneSlice {
  projectName: string;
  leftTab: LeftTab;
  activeSurface: Surface;
  /** Кімната, з якою працюють панелі. */
  activeRoomId: string;
  part: RoomPart | null;
  selectedId: string | null;
  tool: Tool;
  showAllWalls: boolean;
  /** Прогулянка від першої особи в 3D. */
  walking: boolean;
  /** Вечір: денне світло з вікон вимкнене, світять лише лампи. */
  evening: boolean;
  /** Чи показувати тіні в 3D. */
  shadows: boolean;
  snap: boolean;
  canUndo: boolean;
  canRedo: boolean;
  notice: string | null;

  setProjectName: (name: string) => void;
  setActiveRoom: (id: string) => void;
  selectPart: (part: RoomPart | null) => void;
  /** Застосовує зміну кімнат; false — не вийшло, причину показано. */
  editRooms: (change: (layout: Layout<Room>) => Edited<Room>) => boolean;
  addRoom: (room: Pick<Room, "name" | "points" | "height">) => boolean;
  renameRoom: (id: string, name: string) => void;
  removeRoom: (id: string) => void;
  /** Кути кімнати, яку зараз малюють на плані. */
  draft: Point[];
  drawPoint: (p: Point) => void;
  undoPoint: () => void;
  cancelDraw: () => void;
  /** Замикає контур і додає кімнату; false — не вийшло, причину показано. */
  finishDraw: () => boolean;
  setActiveFloor: (id: string) => void;
  /** Новий поверх угорі з обрисами кімнат поточного. */
  addFloor: () => void;
  renameFloor: (id: string, name: string) => void;
  removeFloor: (id: string) => void;
  /** Форма даху; null прибирає дах. */
  setRoof: (shape: Partial<RoofShape> | null) => void;
  setRoofMaterial: (materialId: string | null) => void;
  setRoofColor: (color: string) => void;
  setRoofPrice: (price: number | null) => void;
  /** Підкладка поточного поверху: нова, змінена чи null — прибрати. */
  setUnderlay: (u: Underlay | null) => void;
  patchUnderlay: (patch: Partial<Omit<Underlay, "floor" | "src">>) => void;
  /** Показувати дах у 3D. */
  showRoof: boolean;
  toggleRoof: () => void;
  /** Точка плану в см; без неї елемент стає на вільне місце. */
  addItem: (item: CatalogItem, at?: { x: number; y: number }) => void;
  updateObject: (
    id: string,
    patch: Partial<Omit<SceneObject, "id" | "itemId">>,
  ) => void;
  /** Рух мишею: з прилипанням, якщо воно увімкнене. */
  dragObject: (id: string, at: { x?: number; y?: number }, free: boolean) => void;
  dragOpening: (
    id: string,
    at: WallPlace,
    free: boolean,
  ) => void;
  rotateObject: (id: string, rotation: number, free: boolean) => void;
  duplicateSelected: () => void;
  toggleSnap: () => void;
  updateOpening: (
    id: string,
    patch: Partial<Omit<Opening, "id" | "itemId" | "kind">>,
    quiet?: boolean,
  ) => void;
  assignMaterial: (surface: Surface, materialId: string | null) => void;
  setMaterialColor: (surface: Surface, color: string) => void;
  setCustomPrice: (surface: Surface, price: number | null) => void;
  /** Шари й ділянка поверхні активної кімнати. */
  setSurfaceWork: (surface: Surface, work: Partial<SurfaceWork>) => void;
  setRenovation: (renovation: Renovation) => void;
  setLeftTab: (tab: LeftTab) => void;
  setActiveSurface: (surface: Surface) => void;
  openMaterials: (surface: Surface) => void;
  removeSelected: () => void;
  select: (id: string | null) => void;
  setTool: (tool: Tool) => void;
  toggleWalls: () => void;
  setWalking: (walking: boolean) => void;
  toggleEvening: () => void;
  toggleShadows: () => void;
  setNotice: (notice: string | null) => void;
}

function makeObject(item: CatalogItem, x = 0, y = 0, rotation = 0): SceneObject {
  return {
    id: crypto.randomUUID(),
    itemId: item.id,
    name: item.name,
    x,
    y,
    rotation,
    width: item.width,
    depth: item.depth,
    height: item.height,
  };
}

/** Люстра висить під стелею тієї кімнати, де вона є. */
function toCeiling<T extends SceneObject>(o: T, rooms: Room[]): T {
  if (!isCeilingItem(o.itemId)) return o;
  const free = ownerRoom(rooms, o).height * 100 - o.height;
  return { ...o, elevation: Math.max(0, Math.round(free * 10) / 10) };
}

/** Середина найдовшої ділянки стіни без прорізів і настінних речей. */
function freeWallSpot(
  room: Room,
  rooms: Room[],
  openings: Opening[],
  objects: SceneObject[],
) {
  let best = { length: -1, x: 0, y: 0 };
  room.points.forEach((_, edge) => {
    const e = edgeOf(room.points, edge);
    const busy: [number, number][] = holesIn(room, edge, openings, rooms).map(
      (h) => [h.from, h.to],
    );
    for (const o of objects) {
      if (!isWallItem(o.itemId)) continue;
      const dx = o.x - e.a.x;
      const dy = o.y - e.a.y;
      const along = dx * e.tx + dy * e.ty;
      if (Math.abs(dx * e.nx + dy * e.ny) > 20 || along < 0 || along > e.length)
        continue;
      busy.push([along - o.width / 2, along + o.width / 2]);
    }
    busy.sort((a, b) => a[0] - b[0]);
    let from = 0;
    for (const [a, b] of [...busy, [e.length, e.length] as [number, number]]) {
      if (a - from > best.length) {
        const mid = (from + a) / 2;
        best = { length: a - from, x: e.a.x + e.tx * mid, y: e.a.y + e.ty * mid };
      }
      from = Math.max(from, b);
    }
  });
  return { x: best.x, y: best.y };
}

/**
 * Нова картина чи штори на стіні. Без точки: штори — на вільне вікно
 * активної кімнати, картина — на середину найдовшої стіни. Рядок — причина,
 * чому не вийшло.
 */
function hangItem(
  item: CatalogItem,
  at: { x: number; y: number } | undefined,
  s: Pick<RoomStore, "rooms" | "objects" | "openings" | "activeRoomId">,
): SceneObject | string {
  const { rooms, objects, openings } = s;
  const room = at ? ownerRoom(rooms, at) : activeRoom(s);
  const high = room.height * 100;
  const draft = makeObject(item);
  if (draft.height > high)
    return `«${item.name}» не поміщається в цю кімнату: вона нижча`;
  let target = at;
  if (!target && isCurtains(item.id)) {
    const free = openings.find((w) => {
      if (w.kind !== "window" || w.roomId !== room.id) return false;
      const a = wallAnchor(w, rooms);
      return !objects.some(
        (o) => isCurtains(o.itemId) && Math.hypot(o.x - a.x, o.y - a.y) < 50,
      );
    });
    if (free) {
      target = wallAnchor(free, rooms);
      draft.width = Math.min(
        free.width + CURTAIN_WIDER_CM,
        edgeOf(room.points, free.edge).length,
      );
    }
  }
  target ??= freeWallSpot(room, rooms, openings, objects);
  draft.elevation = isCurtains(item.id)
    ? Math.max(0, high - CURTAIN_GAP_CM - draft.height)
    : Math.max(0, Math.min((mountCenterOf(item.id) ?? PICTURE_CENTER_CM) - draft.height / 2, high - draft.height));
  return (
    mountOnWall(draft, target, at ? rooms : [room]) ??
    `«${item.name}» не поміщається на цій стіні`
  );
}

function makeOpening(
  item: CatalogItem,
  { roomId, edge, offset }: WallPlace,
  room: RoomShape,
): Opening {
  const kind =
    item.category === "door" || item.category === "opening"
      ? item.category
      : "window";
  const free = Math.max(0, room.height * 100 - item.height);
  return {
    id: crypto.randomUUID(),
    itemId: item.id,
    name: item.name,
    kind,
    roomId,
    edge,
    offset,
    width: item.width,
    height: item.height,
    sill: kind === "window" ? Math.min(SILL_CM, free) : 0,
    flip: false,
  };
}

const byId = (id: string) =>
  [...OBJECTS, ...OPENINGS].find((o) => o.id === id)!;

/** Обраний матеріал із типовим кольором; шари й ділянку задають окремо. */
function pickMaterial(materialId: string | null) {
  const m = catalog.materials.find((x) => x.id === materialId);
  return {
    materialId: m?.id ?? null,
    color: m?.colors[0] ?? "#eeeae3",
    customPrice: null,
  };
}

export const makeSurface = (
  surface: Surface,
  materialId: string | null = null,
): SurfaceMaterial => ({
  ...pickMaterial(materialId),
  ...FULL_WORK,
  coats: DEFAULT_COATS[surface],
});

const makeSurfaces = (
  floor: string | null = null,
  wall: string | null = null,
  ceiling: string | null = null,
  baseboard: string | null = null,
): Record<Surface, SurfaceMaterial> => ({
  floor: makeSurface("floor", floor),
  wall: makeSurface("wall", wall),
  tile: makeSurface("tile"),
  ceiling: makeSurface("ceiling", ceiling),
  baseboard: makeSurface("baseboard", baseboard),
  primer: makeSurface("primer"),
  putty: makeSurface("putty"),
});

/** Колір даху без вибраної покрівлі. */
export const ROOF_COLOR = "#8a4b3c";

// Приклад кімнати для роботи без сервера.
const START_ROOM: Room = {
  id: "room-1",
  name: "Вітальня",
  height: 2.7,
  points: rectangle(0, 0, 600, 450),
  surfaces: makeSurfaces("laminate", "wall-paint", "ceiling-paint"),
  renovation: "refresh",
  floor: FIRST_FLOOR.id,
};
const startOpening = (itemId: string, edge: number, offset: number) =>
  makeOpening(byId(itemId), { roomId: START_ROOM.id, edge, offset }, START_ROOM);

export const activeRoom = (s: Pick<RoomStore, "rooms" | "activeRoomId">) =>
  s.rooms.find((r) => r.id === s.activeRoomId) ?? s.rooms[0];

/** Змінює поверхню активної кімнати. */
const withSurface = (
  s: RoomStore,
  surface: Surface,
  patch: Partial<SurfaceMaterial>,
) => ({
  rooms: s.rooms.map((r) =>
    r === activeRoom(s)
      ? {
          ...r,
          surfaces: {
            ...r.surfaces,
            [surface]: { ...r.surfaces[surface], ...patch },
          },
        }
      : r,
  ),
});

export const useRoomStore = create<RoomStore>((set, get) => ({
  projectName: "Вітальня",
  floors: [FIRST_FLOOR],
  activeFloorId: FIRST_FLOOR.id,
  others: {},
  roof: null,
  underlays: [],
  showRoof: false,
  draft: [],
  rooms: [START_ROOM],
  objects: [
    makeObject(byId("rug"), 300, 210),
    makeObject(byId("sofa"), 300, 70),
    makeObject(byId("coffee-table"), 300, 205),
    makeObject(byId("armchair"), 440, 220, 90),
    makeObject(byId("plant"), 50, 50),
    makeObject(byId("bookshelf"), 25, 260, 270),
  ],
  openings: [
    startOpening("window-wide", 0, 300),
    startOpening("door-single", 1, 350),
  ],
  leftTab: "objects",
  activeSurface: "floor",
  activeRoomId: START_ROOM.id,
  part: null,
  selectedId: null,
  tool: "move",
  showAllWalls: false,
  walking: false,
  evening: false,
  shadows: true,
  snap: true,
  canUndo: false,
  canRedo: false,
  notice: null,

  setProjectName: (projectName) => set({ projectName }),

  setActiveRoom: (activeRoomId) =>
    set((s) => ({
      activeRoomId,
      part: s.part?.roomId === activeRoomId ? s.part : null,
    })),

  selectPart: (part) =>
    set((s) => ({
      part,
      selectedId: null,
      activeRoomId: part?.roomId ?? s.activeRoomId,
    })),

  editRooms: (change) => {
    const { rooms, objects, openings, activeFloorId: floor } = get();
    const { layout, error } = change({ rooms, objects, openings });
    if (layout)
      // Нова висота стелі — люстри піднімаються чи опускаються з нею.
      set({
        ...layout,
        rooms: layout.rooms.map((r) => (r.floor === floor ? r : { ...r, floor })),
        objects: layout.objects.map((o) => toCeiling(o, layout.rooms)),
        notice: null,
      });
    else set({ notice: error });
    return layout !== null;
  },

  addRoom: (room) => {
    const id = crypto.randomUUID();
    const { editRooms, activeRoomId } = get();
    const added = editRooms((layout) =>
      edit.addRoom(
        layout,
        { ...room, id, surfaces: makeSurfaces(), renovation: "refresh" },
        activeRoomId,
      ),
    );
    if (added) set({ activeRoomId: id, part: null, selectedId: null });
    return added;
  },

  renameRoom: (id, name) =>
    set((s) => ({
      rooms: s.rooms.map((r) => (r.id === id ? { ...r, name } : r)),
    })),

  removeRoom: (id) => {
    if (!get().editRooms((layout) => edit.removeRoom(layout, id))) return;
    set((s) => ({
      part: null,
      selectedId: null,
      activeRoomId: activeRoom(s).id,
    }));
  },

  drawPoint: (p) => set((s) => ({ draft: [...s.draft, p], notice: null })),

  undoPoint: () => set((s) => ({ draft: s.draft.slice(0, -1), notice: null })),

  cancelDraw: () => set({ draft: [], notice: null }),

  finishDraw: () => {
    const { draft, rooms, editRooms, activeFloorId: floor } = get();
    const points = draftOutline(draft);
    if (!points) {
      const line = draftLine(draft);
      if (!line) {
        set({ notice: "Позначте два кінці стіни або щонайменше 3 кути кімнати" });
        return false;
      }
      // Дві точки — одна стіна: ділить кімнату, через яку проходить.
      let made = "";
      const ok = editRooms((layout) =>
        splitRoom(layout, line[0], line[1], (from, pts) => {
          made = crypto.randomUUID();
          return {
            ...from,
            id: made,
            name: nextRoomName(rooms.map((r) => r.name)),
            points: pts,
            surfaces: structuredClone(from.surfaces),
          };
        }),
      );
      if (ok) set({ draft: [], activeRoomId: made, part: null, selectedId: null, tool: "select" });
      return ok;
    }
    const id = crypto.randomUUID();
    const room: Room = {
      id,
      name: nextRoomName(rooms.map((r) => r.name)),
      height: activeRoom(get())?.height ?? 2.7,
      points,
      floor,
      surfaces: makeSurfaces(),
      renovation: "refresh",
    };
    if (!editRooms((layout) => edit.placeRoom(layout, room))) return false;
    set({ draft: [], activeRoomId: id, part: null, selectedId: null, tool: "select" });
    return true;
  },

  setActiveFloor: (id) =>
    set((s) => {
      const next = switchFloor(s, id);
      if (next === s) return {};
      return {
        ...next,
        activeRoomId: next.rooms[0]?.id ?? "",
        draft: [],
        part: null,
        selectedId: null,
        notice: null,
      };
    }),

  addFloor: () =>
    set((s) => {
      if (s.floors.length >= MAX_FLOORS)
        return { notice: `Можна додати не більше ${MAX_FLOORS} поверхів` };
      const floor = {
        id: crypto.randomUUID(),
        name: `Поверх ${s.floors.length + 1}`,
      };
      // Стіни нового поверху стоять над стінами поточного.
      const rooms: Room[] = s.rooms.map((r) => ({
        id: crypto.randomUUID(),
        name: r.name,
        height: r.height,
        points: r.points,
        floor: floor.id,
        surfaces: makeSurfaces(),
        renovation: "refresh",
      }));
      return {
        floors: [...s.floors, floor],
        activeFloorId: floor.id,
        others: {
          ...s.others,
          [s.activeFloorId]: {
            rooms: s.rooms,
            objects: s.objects,
            openings: s.openings,
          },
        },
        rooms,
        objects: [],
        openings: [],
        activeRoomId: rooms[0].id,
        part: null,
        selectedId: null,
        notice: null,
      };
    }),

  renameFloor: (id, name) =>
    set((s) => ({
      floors: s.floors.map((f) => (f.id === id ? { ...f, name } : f)),
    })),

  removeFloor: (id) => {
    const { floors, activeFloorId, setActiveFloor } = get();
    const at = floors.findIndex((f) => f.id === id);
    if (at < 0) return;
    if (floors.length === 1) {
      set({ notice: "Останній поверх видалити не можна" });
      return;
    }
    // Поточний поверх спершу міняємо на сусідній.
    if (id === activeFloorId) setActiveFloor(floors[at === 0 ? 1 : at - 1].id);
    set((s) => {
      const { [id]: _gone, ...others } = s.others;
      return {
        floors: s.floors.filter((f) => f.id !== id),
        others,
        underlays: s.underlays.filter((u) => u.floor !== id),
      };
    });
  },

  setRoof: (shape) =>
    set((s) => {
      if (shape === null) return { roof: null, showRoof: false };
      const roof: Roof = s.roof ?? {
        kind: "gable",
        pitch: PITCH.initial,
        overhang: OVERHANG.initial,
        ...pickMaterial(null),
        color: ROOF_COLOR,
      };
      // Новий дах одразу показуємо, щоб було видно, що він з'явився.
      return { roof: { ...roof, ...shape }, showRoof: s.roof ? s.showRoof : true };
    }),

  setRoofMaterial: (materialId) =>
    set((s) => {
      if (!s.roof) return {};
      const m = pickMaterial(materialId);
      return {
        roof: { ...s.roof, ...m, color: m.materialId ? m.color : s.roof.color },
      };
    }),

  setRoofColor: (color) =>
    set((s) => (s.roof ? { roof: { ...s.roof, color } } : {})),

  setRoofPrice: (customPrice) =>
    set((s) => (s.roof ? { roof: { ...s.roof, customPrice } } : {})),

  setUnderlay: (u) =>
    set((s) => ({
      underlays: [
        ...s.underlays.filter((x) => x.floor !== s.activeFloorId),
        ...(u ? [{ ...u, floor: s.activeFloorId }] : []),
      ],
    })),

  patchUnderlay: (patch) =>
    set((s) => ({
      underlays: s.underlays.map((u) =>
        u.floor === s.activeFloorId ? { ...u, ...patch } : u,
      ),
    })),

  toggleRoof: () => set((s) => ({ showRoof: !s.showRoof })),

  addItem: (item, at) => {
    const { rooms, objects, openings, snap } = get();
    if (isOpeningCategory(item.category)) {
      const room = activeRoom(get());
      // Без точки пробуємо центри стін активної кімнати по черзі.
      const tries = at
        ? [nearestWall(at, rooms)]
        : room.points.map((_, edge) => ({
            roomId: room.id,
            edge,
            offset: edgeOf(room.points, edge).length / 2,
          }));
      for (const place of tries) {
        const owner = rooms.find((r) => r.id === place.roomId)!;
        const placed = placeOpening(
          makeOpening(item, place, owner),
          openings,
          rooms,
        );
        if (placed) {
          set({
            openings: [...openings, placed],
            selectedId: placed.id,
            part: null,
            notice: null,
          });
          return;
        }
      }
      set({ notice: NO_SPACE });
      return;
    }
    if (isWallItem(item.id)) {
      const placed = hangItem(item, at, get());
      if (typeof placed === "string") set({ notice: placed });
      else
        set({
          objects: [...objects, placed],
          selectedId: placed.id,
          activeRoomId: ownerRoom(rooms, placed).id,
          part: null,
          notice: null,
        });
      return;
    }
    const room = at ? ownerRoom(rooms, at) : activeRoom(get());
    const start = at ?? innerPoint(room.points);
    const draft = makeObject(item, start.x, start.y);
    if (!objectFits(draft, room)) {
      set({ notice: `«${item.name}» не поміщається в цю кімнату` });
      return;
    }
    const placed = at
      ? nearestSpot(
          snap ? { ...draft, ...snapPosition(draft, room.points) } : draft,
          room.points,
        )
      : isCeilingItem(item.id)
        ? nearestSpot(draft, room.points) // під стелею меблі не заважають
        : findFreeSpot(draft, objects, room);
    if (!placed) return;
    set({
      objects: [...objects, toCeiling(placed, rooms)],
      selectedId: placed.id,
      activeRoomId: room.id,
      part: null,
      notice: null,
    });
  },

  updateObject: (id, patch) => {
    const { objects, rooms } = get();
    const current = objects.find((o) => o.id === id);
    if (!current) return;
    const next = { ...current, ...patch };
    next.rotation = normalizeAngle(next.rotation);
    if (isWallItem(current.itemId)) {
      // Настінний об'єкт лишається на стіні; поворот задає сама стіна.
      const hung = mountOnWall(next, next, rooms);
      const high = hung && ownerRoom(rooms, hung).height * 100;
      if (!hung || !high || next.height > high + 0.05) {
        if (!patch.x && !patch.y)
          set({ notice: "З такими розмірами об'єкт не поміститься на стіні" });
        return;
      }
      const elevation = Math.min(
        Math.max(0, next.elevation ?? 0),
        Math.round((high - next.height) * 10) / 10,
      );
      set({
        objects: objects.map((o) =>
          o.id === id ? { ...hung, elevation } : o,
        ),
      });
      return;
    }
    const room = ownerRoom(rooms, next);
    const moved = next.x !== current.x || next.y !== current.y;
    const tooTall =
      next.height !== current.height && next.height > room.height * 100 + 0.05;
    const placed = tooTall ? null : nearestSpot(next, room.points);
    if (!placed) {
      // Під час руху об'єкт просто лишається на місці.
      if (!moved)
        set({ notice: "З такими розмірами об'єкт не поміститься в кімнату" });
      return;
    }
    const hung = toCeiling(placed, rooms);
    set({ objects: objects.map((o) => (o.id === id ? hung : o)) });
  },

  updateOpening: (id, patch, quiet) => {
    const { openings, rooms } = get();
    const current = openings.find((o) => o.id === id);
    if (!current) return;
    const placed = placeOpening({ ...current, ...patch }, openings, rooms);
    if (placed)
      set({ openings: openings.map((o) => (o.id === id ? placed : o)) });
    else if (!quiet)
      set({ notice: "Елемент не поміщається на цій стіні. Зміну не внесено." });
  },

  dragObject: (id, at, free) => {
    const { objects, rooms, snap, updateObject } = get();
    const o = objects.find((x) => x.id === id);
    if (!o) return;
    if (!snap || free || isWallItem(o.itemId)) {
      updateObject(id, { x: at.x ?? o.x, y: at.y ?? o.y });
      return;
    }
    const next = { ...o, x: at.x ?? o.x, y: at.y ?? o.y };
    const snapped = snapPosition(next, ownerRoom(rooms, next).points);
    // Вісь, якою не рухають, не чіпаємо.
    updateObject(id, {
      x: at.x === undefined ? o.x : snapped.x,
      y: at.y === undefined ? o.y : snapped.y,
    });
  },

  dragOpening: (id, at, free) => {
    const { openings, rooms, snap, updateOpening } = get();
    const o = openings.find((x) => x.id === id);
    if (!o) return;
    const next = { ...o, ...at };
    const offset = snap && !free ? snapOffset(next, rooms) : at.offset;
    updateOpening(id, { ...at, offset }, true);
  },

  rotateObject: (id, rotation, free) => {
    const { snap, updateObject, objects } = get();
    const o = objects.find((x) => x.id === id);
    if (!o || isWallItem(o.itemId)) return; // повернутий до кімнати завжди
    updateObject(id, { rotation: snap && !free ? snapAngle(rotation) : rotation });
  },

  duplicateSelected: () => {
    const { objects, openings, rooms, selectedId } = get();
    const id = crypto.randomUUID();
    const object = objects.find((o) => o.id === selectedId);
    if (object) {
      const copy = { ...object, id, x: object.x + 20, y: object.y + 20 };
      let placed: SceneObject | null;
      if (isWallItem(object.itemId)) {
        // Копію зсуваємо вздовж тієї самої стіни.
        const a = (object.rotation * Math.PI) / 180;
        const step = object.width + 20;
        placed = mountOnWall(
          copy,
          { x: object.x + Math.cos(a) * step, y: object.y + Math.sin(a) * step },
          rooms,
        );
      } else placed = nearestSpot(copy, ownerRoom(rooms, object).points);
      if (placed) set({ objects: [...objects, placed], selectedId: id });
      return;
    }
    const opening = openings.find((o) => o.id === selectedId);
    if (!opening) return;
    const placed = placeOpening({ ...opening, id }, openings, rooms);
    if (placed) set({ openings: [...openings, placed], selectedId: id });
    else set({ notice: NO_SPACE });
  },

  toggleSnap: () => set((s) => ({ snap: !s.snap })),

  assignMaterial: (surface, materialId) =>
    // Інший матеріал — ті самі шари й ділянка.
    set((s) => withSurface(s, surface, pickMaterial(materialId))),
  setMaterialColor: (surface, color) =>
    set((s) => withSurface(s, surface, { color })),
  setCustomPrice: (surface, customPrice) =>
    set((s) => withSurface(s, surface, { customPrice })),
  setSurfaceWork: (surface, work) =>
    set((s) => withSurface(s, surface, work)),
  setRenovation: (renovation) =>
    set((s) => ({
      rooms: s.rooms.map((r) => (r === activeRoom(s) ? { ...r, renovation } : r)),
    })),
  setLeftTab: (leftTab) => set({ leftTab }),
  setActiveSurface: (activeSurface) => set({ activeSurface }),
  openMaterials: (activeSurface) =>
    set({ activeSurface, leftTab: "materials" }),

  removeSelected: () => {
    const { part, editRooms } = get();
    if (part) {
      if (
        part.kind === "corner" &&
        editRooms((l) => edit.removeCorner(l, part.roomId, part.index))
      )
        set({ part: null });
      return;
    }
    set((s) => ({
      objects: s.objects.filter((o) => o.id !== s.selectedId),
      openings: s.openings.filter((o) => o.id !== s.selectedId),
      selectedId: null,
    }));
  },

  select: (selectedId) =>
    set((s) => {
      const object = s.objects.find((o) => o.id === selectedId);
      const opening = s.openings.find((o) => o.id === selectedId);
      const room = object ? ownerRoom(s.rooms, object).id : opening?.roomId;
      return { selectedId, part: null, activeRoomId: room ?? s.activeRoomId };
    }),
  setTool: (tool) => set({ tool, draft: [] }),
  toggleWalls: () => set((s) => ({ showAllWalls: !s.showAllWalls })),
  setWalking: (walking) => set({ walking, selectedId: null }),
  toggleEvening: () => set((s) => ({ evening: !s.evening })),
  toggleShadows: () => set((s) => ({ shadows: !s.shadows })),
  setNotice: (notice) => set({ notice }),
}));
