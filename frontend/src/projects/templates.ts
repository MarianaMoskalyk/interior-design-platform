import { emptyProject } from "../api/projectData";
import type { ProjectInput } from "../api/projectData";
import { catalog } from "../store/catalog";
import { OBJECTS, OPENINGS } from "../editor/catalogData";
import type { Opening, SceneObject } from "../editor/geometry";

// Редактор працює з однією прямокутною кімнатою, тому й шаблони — кімнати.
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

function opening(itemId: string, wall: Opening["wall"], offset: number): Opening {
  const { name, category, width, height } = OPENINGS.find(
    (o) => o.id === itemId,
  )!;
  const kind = category === "door" ? "door" : "window";
  return {
    id: crypto.randomUUID(),
    itemId,
    name,
    kind,
    wall,
    offset,
    width,
    height,
    sill: kind === "door" ? 0 : 80,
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
    ] as const
  )
    .filter(([, id]) => catalog.materials.some((m) => m.id === id))
    .map(([surface_type, material_id]) => ({
      surface_type,
      material_id,
      custom_price: null,
    }));
  return {
    name,
    room_length: length,
    room_width: width,
    room_height: 2.7,
    scene_data: {
      version: 1,
      objects,
      openings,
      colors: { floor: "#c9a479", wall: "#f1ece2", ceiling: "#fafafa" },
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
        [opening("window-wide", "north", 300), opening("door-single", "east", 350)],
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
          opening("window-single", "west", 150),
          opening("door-single", "south", 380),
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
          opening("window-wide", "north", 520),
          opening("door-single", "south", 280),
        ],
      ),
  },
];
