import { emptyProject } from "../api/projectData";
import type { ProjectInput, SavedWork } from "../api/projectData";
import { catalog } from "../store/catalog";
import { OBJECTS, OPENINGS } from "../editor/catalogData";
import { rectangle } from "../editor/geometry";
import type { Opening, SceneObject } from "../editor/geometry";

const ROOM_ID = "room-1";
// Стіни прямокутника за годинниковою стрілкою.
const NORTH = 0;
const EAST = 1;
const SOUTH = 2;
const WEST = 3;

export interface Template {
  id: string;
  title: string;
  text: string;
  build: () => ProjectInput;
}

function object(itemId: string, x: number, y: number, rotation = 0): SceneObject {
  const { name, width, depth, height } = OBJECTS.find((o) => o.id === itemId)!;
  const id = crypto.randomUUID();
  return { id, itemId, name, x, y, rotation, width, depth, height };
}

function opening(itemId: string, edge: number, offset: number, roomId = ROOM_ID): Opening {
  const { name, category, width, height } = OPENINGS.find(
    (o) => o.id === itemId,
  )!;
  const kind =
    category === "door" || category === "opening" ? category : "window";
  return {
    id: crypto.randomUUID(),
    itemId,
    name,
    kind,
    roomId,
    edge,
    offset,
    width,
    height,
    sill: kind === "window" ? 80 : 0,
    flip: false,
  };
}

function furnished(
  name: string,
  length: number,
  width: number,
  objects: SceneObject[],
  openings: Opening[],
): ProjectInput {
  // Матеріал міг зникнути з каталогу; тоді поверхня лишиться без нього.
  const materials = (
    [
      ["floor", "laminate"],
      ["wall", "wall-paint"],
      ["ceiling", "ceiling-paint"],
      ["baseboard", "baseboard-mdf"],
    ] as const
  )
    .filter(([, id]) => catalog.materials.some((m) => m.id === id))
    .map(([surface_type, material_id]) => ({
      room_id: ROOM_ID,
      surface_type,
      material_id,
      custom_price: null,
    }));
  return {
    name,
    scene_data: {
      version: 2,
      rooms: [
        {
          id: ROOM_ID,
          name,
          height: 2.7,
          points: rectangle(0, 0, length * 100, width * 100),
          colors: {
            floor: "#c9a479",
            wall: "#f1ece2",
            ceiling: "#fafafa",
            baseboard: "#ffffff",
          },
        },
      ],
      objects,
      openings,
    },
    materials,
  };
}

/** Кімната квартири: прямокутник, матеріали й смуга плитки. */
interface Space {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  floor: string;
  wall: string;
  /** Плитка на стінах: номери стін і смуга, см. */
  tile?: { walls: number[]; from: number; to: number };
}

const DRY = { floor: "laminate", wall: "wall-paint" };
const WET = { floor: "floor-tile", wall: "wall-paint" };
const FLOOR_COLOR: Record<string, string> = { laminate: "#c9a479", "floor-tile": "#d8d4cc" };

/** Квартира з кількох кімнат; стіни між ними — 12 см. */
function apartment(
  name: string,
  spaces: Space[],
  objects: SceneObject[],
  openings: Opening[],
): ProjectInput {
  const has = (id: string) => catalog.materials.some((m) => m.id === id);
  const materials: ProjectInput["materials"] = [];
  for (const r of spaces) {
    const chosen: [ProjectInput["materials"][number]["surface_type"], string | null][] = [
      ["floor", r.floor],
      ["wall", r.wall],
      ["ceiling", "ceiling-paint"],
      ["baseboard", r.floor === "laminate" ? "baseboard-mdf" : null],
      ["tile", r.tile ? "tile-wall" : null],
    ];
    for (const [surface_type, material_id] of chosen)
      if (material_id && has(material_id))
        materials.push({ room_id: r.id, surface_type, material_id, custom_price: null });
  }
  return {
    name,
    scene_data: {
      version: 2,
      rooms: spaces.map((r) => {
        const work: SavedWork | undefined = r.tile && {
          surfaces: { tile: { walls: r.tile.walls, band: { from: r.tile.from, to: r.tile.to } } },
        };
        return {
          id: r.id,
          name: r.name,
          height: 2.6,
          points: rectangle(r.x, r.y, r.w, r.h),
          colors: {
            floor: FLOOR_COLOR[r.floor] ?? "#c9a479",
            wall: "#f1ece2",
            ceiling: "#fafafa",
            baseboard: "#ffffff",
            tile: "#eef1f2",
          },
          ...(work && { work }),
        };
      }),
      objects,
      openings,
    },
    materials,
  };
}

export const TEMPLATES: Template[] = [
  {
    id: "empty",
    title: "Порожня кімната",
    text: "5 × 4 м, лише двері",
    build: emptyProject,
  },
  {
    id: "living",
    title: "Вітальня",
    text: "6 × 4,5 м, диван і крісло",
    build: () =>
      furnished(
        "Вітальня",
        6,
        4.5,
        [
          object("rug", 300, 210),
          object("sofa", 300, 70),
          object("coffee-table", 300, 205),
          object("armchair", 440, 220, 90),
          object("plant", 50, 50),
          object("bookshelf", 15, 260, 270),
        ],
        [opening("window-wide", NORTH, 300), opening("door-single", EAST, 350)],
      ),
  },
  {
    id: "bedroom",
    title: "Спальня",
    text: "4,5 × 4 м, ліжко й шафа",
    build: () =>
      furnished(
        "Спальня",
        4.5,
        4,
        [
          object("rug", 200, 230),
          object("bed", 200, 100),
          object("nightstand", 85, 20),
          object("nightstand", 315, 20),
          object("wardrobe", 30, 330, 270),
        ],
        [
          opening("window-single", WEST, 250),
          opening("door-single", SOUTH, 70),
        ],
      ),
  },
  {
    id: "studio",
    title: "Студія",
    text: "7 × 5 м, вітальня й кухня разом",
    build: () =>
      furnished(
        "Студія",
        7,
        5,
        [
          object("kitchen", 125, 30),
          object("dining-table", 170, 200),
          object("chair", 140, 140),
          object("chair", 200, 140),
          object("chair", 140, 260, 180),
          object("chair", 200, 260, 180),
          object("rug", 520, 200),
          object("sofa", 520, 70),
          object("coffee-table", 520, 195),
          object("tv-stand", 480, 478, 180),
          object("bookshelf", 15, 340, 270),
        ],
        [
          opening("window-wide", NORTH, 520),
          opening("door-single", SOUTH, 420),
        ],
      ),
  },
  {
    id: "flat-1",
    title: "Однокімнатна квартира",
    text: "≈ 37 м²: кімната, кухня, передпокій, санвузол",
    build: () =>
      apartment(
        "Однокімнатна квартира",
        [
          { id: "kitchen", name: "Кухня", x: 0, y: 0, w: 300, h: 250, ...WET, tile: { walls: [WEST], from: 85, to: 145 } },
          { id: "room", name: "Кімната", x: 312, y: 0, w: 450, h: 380, ...DRY },
          { id: "hall", name: "Передпокій", x: 0, y: 262, w: 300, h: 150, ...DRY },
          { id: "bath", name: "Санвузол", x: 0, y: 424, w: 220, h: 170, ...WET, tile: { walls: [NORTH, EAST, SOUTH, WEST], from: 0, to: 200 } },
        ],
        [
          // Кухня: гарнітур уздовж лівої стіни, стіл біля вікна.
          object("fridge", 33, 40, 270),
          object("kitchen-sink", 30, 112, 270),
          object("stove", 30, 182, 270),
          object("dining-table", 190, 65),
          object("chair", 155, 130, 180),
          object("chair", 225, 130, 180),
          // Кімната.
          object("bed", 662, 190, 90),
          object("nightstand", 742, 88, 90),
          object("nightstand", 742, 292, 90),
          object("wardrobe", 375, 30),
          object("sofa", 520, 335, 180),
          // Санвузол.
          object("bathtub", 87, 556),
          object("toilet", 187, 470, 90),
          object("washbasin", 24, 470, 270),
        ],
        [
          opening("window-single", NORTH, 150, "kitchen"),
          opening("window-wide", NORTH, 225, "room"),
          opening("door-single", WEST, 75, "hall"),
          // Двері відчиняються в кімнати, щоб не зачіпати одні одних у передпокої.
          opening("door-single", SOUTH, 60, "kitchen"),
          opening("door-single", WEST, 59, "room"),
          opening("door-single", NORTH, 95, "bath"),
        ],
      ),
  },
  {
    id: "flat-2",
    title: "Двокімнатна квартира",
    text: "≈ 54 м²: вітальня, спальня, кухня, санвузол",
    build: () =>
      apartment(
        "Двокімнатна квартира",
        [
          { id: "kitchen", name: "Кухня", x: 0, y: 0, w: 300, h: 280, ...WET, tile: { walls: [WEST], from: 85, to: 145 } },
          { id: "living", name: "Вітальня", x: 312, y: 0, w: 450, h: 400, ...DRY },
          { id: "hall", name: "Передпокій", x: 0, y: 292, w: 300, h: 300, ...DRY },
          { id: "bedroom", name: "Спальня", x: 312, y: 412, w: 450, h: 350, ...DRY },
          { id: "bath", name: "Санвузол", x: 0, y: 604, w: 220, h: 170, ...WET, tile: { walls: [NORTH, EAST, SOUTH, WEST], from: 0, to: 200 } },
        ],
        [
          object("fridge", 33, 40, 270),
          object("kitchen-sink", 30, 112, 270),
          object("stove", 30, 182, 270),
          object("dining-table", 190, 65),
          object("chair", 155, 130, 180),
          object("chair", 225, 130, 180),
          object("rug", 600, 200, 90),
          object("sofa", 717, 200, 90),
          object("coffee-table", 600, 200, 90),
          object("tv-stand", 332, 150, 270),
          object("armchair", 520, 340, 180),
          object("bed", 560, 512),
          object("nightstand", 435, 432),
          object("nightstand", 685, 432),
          object("wardrobe", 420, 732, 180),
          object("dresser", 680, 740, 180),
          object("bathtub", 87, 736),
          object("toilet", 187, 650, 90),
          object("washbasin", 24, 650, 270),
        ],
        [
          opening("window-single", NORTH, 150, "kitchen"),
          opening("window-wide", NORTH, 225, "living"),
          opening("window-single", EAST, 175, "bedroom"),
          opening("door-single", WEST, 150, "hall"),
          opening("door-single", SOUTH, 60, "kitchen"),
          opening("door-single", WEST, 54, "living"),
          opening("door-single", WEST, 260, "bedroom"),
          opening("door-single", NORTH, 95, "bath"),
        ],
      ),
  },
];
