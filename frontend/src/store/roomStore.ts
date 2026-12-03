import { create } from "zustand";
import {
  WALLS,
  clampToRoom,
  findFreeSpot,
  nearestWall,
  normalizeAngle,
  objectFits,
  placeOpening,
  snapAngle,
  snapOffset,
  snapPosition,
  wallLength,
} from "../editor/geometry";
import type {
  Opening,
  RoomDimensions,
  SceneObject,
} from "../editor/geometry";
import type { Surface } from "../calc/estimate";
import { OBJECTS, OPENINGS } from "../editor/catalogData";
import { catalog } from "./catalog";
import type { CatalogItem } from "../editor/catalogData";

export type { Opening, RoomDimensions, SceneObject };
export type Tool = "select" | "move" | "rotate" | "measure";

export type LeftTab = "structures" | "objects" | "materials";

export interface SurfaceMaterial {
  materialId: string | null;
  color: string;
  /** Ціна користувача; null — брати з каталогу. */
  customPrice: number | null;
}

const SILL_CM = 80; // типова висота підвіконня
const NO_SPACE = "На стінах немає вільного місця для цього елемента";

/** Частина стану, яку зберігаємо й можемо скасувати. */
export interface SceneSlice {
  dimensions: RoomDimensions;
  objects: SceneObject[];
  openings: Opening[];
  surfaces: Record<Surface, SurfaceMaterial>;
}

export interface RoomStore extends SceneSlice {
  projectName: string;
  leftTab: LeftTab;
  activeSurface: Surface;
  selectedId: string | null;
  tool: Tool;
  showAllWalls: boolean;
  snap: boolean;
  canUndo: boolean;
  canRedo: boolean;
  notice: string | null;

  setProjectName: (name: string) => void;
  /** Повертає текст помилки, якщо двері чи вікна не поміщаються. */
  setDimensions: (dimensions: RoomDimensions) => string | null;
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
    at: { wall: Opening["wall"]; offset: number },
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
  setLeftTab: (tab: LeftTab) => void;
  setActiveSurface: (surface: Surface) => void;
  openMaterials: (surface: Surface) => void;
  removeSelected: () => void;
  select: (id: string | null) => void;
  setTool: (tool: Tool) => void;
  toggleWalls: () => void;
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

function makeOpening(
  item: CatalogItem,
  wall: Opening["wall"],
  offset: number,
  room: RoomDimensions,
): Opening {
  const kind = item.category === "door" ? "door" : "window";
  const free = Math.max(0, room.height * 100 - item.height);
  return {
    id: crypto.randomUUID(),
    itemId: item.id,
    name: item.name,
    kind,
    wall,
    offset,
    width: item.width,
    height: item.height,
    sill: kind === "door" ? 0 : Math.min(SILL_CM, free),
    flip: false,
  };
}

const byId = (id: string) =>
  [...OBJECTS, ...OPENINGS].find((o) => o.id === id)!;

function makeSurface(materialId: string | null): SurfaceMaterial {
  const m = catalog.materials.find((x) => x.id === materialId);
  return {
    materialId: m?.id ?? null,
    color: m?.colors[0] ?? "#eeeae3",
    customPrice: null,
  };
}

// Приклад кімнати для роботи без сервера.
const START_ROOM: RoomDimensions = { length: 6, width: 4.5, height: 2.7 };

export const useRoomStore = create<RoomStore>((set, get) => ({
  projectName: "Вітальня",
  dimensions: START_ROOM,
  objects: [
    makeObject(byId("rug"), 300, 210),
    makeObject(byId("sofa"), 300, 70),
    makeObject(byId("coffee-table"), 300, 205),
    makeObject(byId("armchair"), 440, 220, 90),
    makeObject(byId("plant"), 50, 50),
    makeObject(byId("bookshelf"), 25, 260, 270),
  ],
  openings: [
    makeOpening(byId("window-wide"), "north", 300, START_ROOM),
    makeOpening(byId("door-single"), "east", 350, START_ROOM),
  ],
  surfaces: {
    floor: makeSurface("laminate"),
    wall: makeSurface("wall-paint"),
    ceiling: makeSurface("ceiling-paint"),
  },
  leftTab: "objects",
  activeSurface: "floor",
  selectedId: null,
  tool: "move",
  showAllWalls: false,
  snap: true,
  canUndo: false,
  canRedo: false,
  notice: null,

  setProjectName: (projectName) => set({ projectName }),

  setDimensions: (dimensions) => {
    const openings: Opening[] = [];
    for (const o of get().openings) {
      const placed = placeOpening(o, openings, dimensions);
      if (!placed)
        return `«${o.name}» не поміщається в кімнату таких розмірів. Зменште або видаліть цей елемент.`;
      openings.push(placed);
    }
    set((s) => ({
      dimensions,
      openings,
      objects: s.objects.map((o) => clampToRoom(o, dimensions)),
    }));
    return null;
  },

  addItem: (item, at) => {
    const { dimensions: room, objects, openings } = get();
    if (item.category === "door" || item.category === "window") {
      const first = at && nearestWall(at.x, at.y, room);
      // Без точки пробуємо центри стін по черзі.
      const tries = first
        ? [first]
        : WALLS.map((wall) => ({ wall, offset: wallLength(wall, room) / 2 }));
      for (const { wall, offset } of tries) {
        const placed = placeOpening(
          makeOpening(item, wall, offset, room),
          openings,
          room,
        );
        if (placed) {
          set({
            openings: [...openings, placed],
            selectedId: placed.id,
            notice: null,
          });
          return;
        }
      }
      set({ notice: NO_SPACE });
      return;
    }
    const draft = makeObject(item, at?.x, at?.y);
    if (!objectFits(draft, room)) {
      set({ notice: `«${item.name}» не поміщається в цю кімнату` });
      return;
    }
    const placed = at
      ? clampToRoom(
          get().snap ? { ...draft, ...snapPosition(draft, room) } : draft,
          room,
        )
      : findFreeSpot(draft, objects, room);
    set({
      objects: [...objects, placed],
      selectedId: placed.id,
      notice: null,
    });
  },

  updateObject: (id, patch) => {
    const { objects, dimensions } = get();
    const current = objects.find((o) => o.id === id);
    if (!current) return;
    const next = { ...current, ...patch };
    next.rotation = normalizeAngle(next.rotation);
    const resized =
      next.width !== current.width ||
      next.depth !== current.depth ||
      next.height !== current.height;
    if (resized && !objectFits(next, dimensions)) {
      set({ notice: "З такими розмірами об'єкт не поміститься в кімнату" });
      return;
    }
    const placed = clampToRoom(next, dimensions);
    set({ objects: objects.map((o) => (o.id === id ? placed : o)) });
  },

  updateOpening: (id, patch, quiet) => {
    const { openings, dimensions } = get();
    const current = openings.find((o) => o.id === id);
    if (!current) return;
    const placed = placeOpening({ ...current, ...patch }, openings, dimensions);
    if (placed)
      set({ openings: openings.map((o) => (o.id === id ? placed : o)) });
    else if (!quiet)
      set({ notice: "Елемент не поміщається на цій стіні. Зміну не внесено." });
  },

  dragObject: (id, at, free) => {
    const { objects, dimensions, snap, updateObject } = get();
    const o = objects.find((x) => x.id === id);
    if (!o) return;
    if (!snap || free) {
      updateObject(id, at);
      return;
    }
    const snapped = snapPosition({ ...o, ...at }, dimensions);
    // Вісь, якою не рухають, не чіпаємо.
    updateObject(id, {
      x: at.x === undefined ? o.x : snapped.x,
      y: at.y === undefined ? o.y : snapped.y,
    });
  },

  dragOpening: (id, at, free) => {
    const { openings, dimensions, snap, updateOpening } = get();
    const o = openings.find((x) => x.id === id);
    if (!o) return;
    const next = { ...o, ...at };
    const offset = snap && !free ? snapOffset(next, dimensions) : at.offset;
    updateOpening(id, { wall: at.wall, offset }, true);
  },

  rotateObject: (id, rotation, free) => {
    const { snap, updateObject } = get();
    updateObject(id, { rotation: snap && !free ? snapAngle(rotation) : rotation });
  },

  duplicateSelected: () => {
    const { objects, openings, dimensions, selectedId } = get();
    const id = crypto.randomUUID();
    const object = objects.find((o) => o.id === selectedId);
    if (object) {
      const copy = { ...object, id, x: object.x + 20, y: object.y + 20 };
      set({
        objects: [...objects, clampToRoom(copy, dimensions)],
        selectedId: id,
      });
      return;
    }
    const opening = openings.find((o) => o.id === selectedId);
    if (!opening) return;
    const placed = placeOpening({ ...opening, id }, openings, dimensions);
    if (placed) set({ openings: [...openings, placed], selectedId: id });
    else set({ notice: NO_SPACE });
  },

  toggleSnap: () => set((s) => ({ snap: !s.snap })),

  assignMaterial: (surface, materialId) =>
    set((s) => ({
      surfaces: { ...s.surfaces, [surface]: makeSurface(materialId) },
    })),
  setMaterialColor: (surface, color) =>
    set((s) => ({
      surfaces: { ...s.surfaces, [surface]: { ...s.surfaces[surface], color } },
    })),
  setCustomPrice: (surface, customPrice) =>
    set((s) => ({
      surfaces: {
        ...s.surfaces,
        [surface]: { ...s.surfaces[surface], customPrice },
      },
    })),
  setLeftTab: (leftTab) => set({ leftTab }),
  setActiveSurface: (activeSurface) => set({ activeSurface }),
  openMaterials: (activeSurface) =>
    set({ activeSurface, leftTab: "materials" }),

  removeSelected: () =>
    set((s) => ({
      objects: s.objects.filter((o) => o.id !== s.selectedId),
      openings: s.openings.filter((o) => o.id !== s.selectedId),
      selectedId: null,
    })),

  select: (selectedId) => set({ selectedId }),
  setTool: (tool) => set({ tool }),
  toggleWalls: () => set((s) => ({ showAllWalls: !s.showAllWalls })),
  setNotice: (notice) => set({ notice }),
}));
