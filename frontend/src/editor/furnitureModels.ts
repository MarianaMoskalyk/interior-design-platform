import { modelOf } from "../store/catalog";
import { archProfile, archRise, isCurved } from "./arch";
import type { ArchShape } from "./arch";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { isDoubleDoor } from "./geometry";
import type { OpeningKind } from "./geometry";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { uploadedGeometry } from "./uploadedModels";

// Моделі будуються з простих тіл і зливаються в одну геометрію з кольорами
// вершин: один об'єкт — один виклик малювання (важливо для 30 FPS).
// Розміри в метрах, низ моделі на y = 0, перед дивиться в бік +Z.

type Shape = "box" | "cylinder" | "sphere";
interface Part {
  shape?: Shape;
  size: [number, number, number];
  at: [number, number, number]; // центр
  color: string;
  /** Поворот навколо осі z (у площині стіни), радіани. */
  turn?: number;
}

const FABRIC = "#b9ad9d";
const FABRIC_2 = "#cdc3b5";
const GREEN = "#7f8a6d";
const WOOD = "#b98d60";
const WOOD_DARK = "#8f6a45";
const WHITE = "#eceae6";
const METAL = "#4a4d57";

function legs(w: number, d: number, h: number, t: number, color = WOOD_DARK): Part[] {
  const x = w / 2 - t;
  const z = d / 2 - t;
  return [
    [-x, -z],
    [x, -z],
    [-x, z],
    [x, z],
  ].map(([lx, lz]) => ({
    size: [t, h, t],
    at: [lx, h / 2, lz],
    color,
  }));
}

function seat(w: number, d: number, h: number, fabric: string, cushions: number): Part[] {
  const arm = Math.min(0.16, w * 0.16);
  const leg = h * 0.12;
  const inner = w - arm * 2;
  const back = d * 0.24;
  return [
    ...legs(w, d, leg, 0.05),
    { size: [w, h * 0.33, d], at: [0, leg + h * 0.165, 0], color: fabric },
    { size: [w, h - leg, back], at: [0, leg + (h - leg) / 2, -d / 2 + back / 2], color: fabric },
    ...[-1, 1].map<Part>((s) => ({
      size: [arm, h * 0.6, d],
      at: [(s * (w - arm)) / 2, leg + h * 0.3, 0],
      color: fabric,
    })),
    ...Array.from({ length: cushions }, (_, i): Part => ({
      size: [(inner / cushions) * 0.97, h * 0.15, d - back],
      at: [
        -inner / 2 + (inner / cushions) * (i + 0.5),
        leg + h * 0.4,
        back / 2,
      ],
      color: FABRIC_2,
    })),
  ];
}

function cabinet(w: number, d: number, h: number, doors: number, body: string, front: string): Part[] {
  const f = 0.02;
  const dw = w / doors;
  return [
    { size: [w, h, d - f], at: [0, h / 2, -f / 2], color: body },
    ...Array.from({ length: doors }, (_, i): Part[] => {
      const x = -w / 2 + dw * (i + 0.5);
      return [
        { size: [dw * 0.96, h * 0.95, f], at: [x, h / 2, d / 2 - f / 2], color: front },
        {
          size: [0.015, Math.min(0.2, h * 0.3), 0.02],
          at: [x + (i % 2 ? -1 : 1) * dw * 0.38, h / 2, d / 2],
          color: METAL,
        },
      ];
    }).flat(),
  ];
}

function drawers(w: number, d: number, h: number, rows: number): Part[] {
  const f = 0.02;
  const rh = h / rows;
  return [
    { size: [w, h, d - f], at: [0, h / 2, -f / 2], color: WOOD },
    ...Array.from({ length: rows }, (_, i): Part => ({
      size: [w * 0.94, rh * 0.86, f],
      at: [0, rh * (i + 0.5), d / 2 - f / 2],
      color: "#c9a074",
    })),
  ];
}

function table(w: number, d: number, h: number): Part[] {
  const top = Math.min(0.04, h * 0.1);
  return [
    ...legs(w, d, h - top, 0.05),
    { size: [w, top, d], at: [0, h - top / 2, 0], color: WOOD },
  ];
}

function chair(w: number, d: number, h: number, seatH: number): Part[] {
  return [
    ...legs(w, d, seatH, 0.035),
    { size: [w, 0.05, d], at: [0, seatH, 0], color: FABRIC },
    { size: [w, (h - seatH) * 0.65, 0.04], at: [0, h - (h - seatH) * 0.325, -d / 2 + 0.02], color: FABRIC },
    ...[-1, 1].map<Part>((s) => ({
      size: [0.03, h - seatH, 0.03],
      at: [s * (w / 2 - 0.03), seatH + (h - seatH) / 2, -d / 2 + 0.02],
      color: WOOD_DARK,
    })),
  ];
}

const BUILDERS: Record<string, (w: number, d: number, h: number) => Part[]> = {
  sofa: (w, d, h) => seat(w, d, h, FABRIC, w > 1.3 ? 3 : 2),
  armchair: (w, d, h) => seat(w, d, h, GREEN, 1),
  "coffee-table": table,
  "dining-table": table,
  "tv-stand": (w, d, h) => cabinet(w, d, h, 3, WOOD_DARK, WOOD),
  wardrobe: (w, d, h) => cabinet(w, d, h, Math.max(2, Math.round(w / 0.5)), WOOD, WHITE),
  nightstand: (w, d, h) => drawers(w, d, h, 2),
  dresser: (w, d, h) => drawers(w, d, h, 4),
  chair: (w, d, h) => chair(w, d, h, h * 0.5),
  "bar-stool": (w, d, h) => chair(w, d, h, h * 0.7),
  kitchen: (w, d, h) => [
    ...cabinet(w, d * 0.96, h - 0.04, Math.max(2, Math.round(w / 0.6)), WHITE, "#d9dcd6"),
    { size: [w, 0.04, d], at: [0, h - 0.02, 0], color: "#6b6e75" },
  ],
  "kitchen-base": (w, d, h) => [
    ...cabinet(w, d * 0.96, h - 0.04, Math.max(1, Math.round(w / 0.5)), WHITE, "#d9dcd6"),
    { size: [w, 0.04, d], at: [0, h - 0.02, 0], color: "#6b6e75" },
  ],
  "kitchen-wall": (w, d, h) => cabinet(w, d, h, Math.max(1, Math.round(w / 0.4)), WHITE, "#d9dcd6"),
  "kitchen-sink": (w, d, h) => [
    ...cabinet(w, d * 0.96, h - 0.04, 2, WHITE, "#d9dcd6"),
    { size: [w, 0.04, d], at: [0, h - 0.02, 0], color: "#6b6e75" },
    { size: [w * 0.6, 0.015, d * 0.55], at: [0, h + 0.001, d * 0.05], color: "#b9bec6" },
    { shape: "cylinder", size: [0.03, 0.25, 0.03], at: [0, h + 0.125, -d * 0.35], color: METAL },
    { size: [0.025, 0.025, 0.18], at: [0, h + 0.24, -d * 0.27], color: METAL },
  ],
  stove: (w, d, h) => [
    { size: [w, h - 0.02, d], at: [0, (h - 0.02) / 2, 0], color: "#e6e7e9" },
    { size: [w, 0.02, d], at: [0, h - 0.01, 0], color: "#1f2126" },
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map<Part>((sz) => ({
        shape: "cylinder",
        size: [w * 0.28, 0.006, w * 0.28],
        at: [sx * w * 0.22, h + 0.003, sz * d * 0.22],
        color: "#3b3e46",
      })),
    ),
    { size: [w * 0.85, h * 0.55, 0.01], at: [0, h * 0.38, d / 2 + 0.005], color: "#2a2c31" },
    { size: [w * 0.6, 0.02, 0.03], at: [0, h * 0.7, d / 2 + 0.02], color: METAL },
  ],
  fridge: (w, d, h) => [
    { size: [w, h, d], at: [0, h / 2, 0], color: "#f2f3f4" },
    { size: [w * 0.98, 0.006, 0.01], at: [0, h * 0.62, d / 2 + 0.003], color: "#c4c7cc" },
    ...[h * 0.45, h * 0.8].map<Part>((y) => ({ size: [0.02, 0.25, 0.03], at: [w * 0.4, y, d / 2 + 0.015], color: METAL })),
  ],
  bathtub: (w, d, h) => [
    { size: [w, h, d], at: [0, h / 2, 0], color: "#f7f7f7" },
    { size: [w - 0.12, 0.01, d - 0.12], at: [0, h - 0.004, 0], color: "#dfe7ec" },
    { shape: "cylinder", size: [0.03, 0.12, 0.03], at: [-w / 2 + 0.12, h + 0.06, -d / 2 + 0.05], color: METAL },
  ],
  shower: (w, d, h) => [
    { size: [w, 0.12, d], at: [0, 0.06, 0], color: "#f5f5f5" },
    { size: [0.01, h - 0.12, d], at: [-w / 2 + 0.005, (h + 0.12) / 2, 0], color: "#cfe0e6" },
    { size: [w, h - 0.12, 0.01], at: [0, (h + 0.12) / 2, d / 2 - 0.005], color: "#d8e7ec" },
    { size: [0.02, h - 0.12, 0.02], at: [w / 2 - 0.01, (h + 0.12) / 2, d / 2 - 0.01], color: METAL },
    { shape: "cylinder", size: [0.02, h * 0.85, 0.02], at: [w * 0.3, h * 0.45, -d / 2 + 0.03], color: METAL },
    { shape: "cylinder", size: [0.2, 0.02, 0.2], at: [w * 0.15, h * 0.88, -d / 2 + 0.15], color: METAL },
  ],
  toilet: (w, d, h) => [
    { shape: "cylinder", size: [w * 0.7, h * 0.5, d * 0.5], at: [0, h * 0.25, d * 0.08], color: "#fafafa" },
    { shape: "cylinder", size: [w, h * 0.12, d * 0.62], at: [0, h * 0.56, d * 0.12], color: "#f3f3f3" },
    { size: [w, h * 0.5, d * 0.25], at: [0, h * 0.75, -d / 2 + d * 0.125], color: "#fafafa" },
  ],
  washbasin: (w, d, h) => [
    ...cabinet(w, d * 0.9, h - 0.12, 2, WHITE, "#e3ded6"),
    { size: [w, 0.12, d], at: [0, h - 0.06, 0], color: "#fafafa" },
    { size: [w * 0.65, 0.01, d * 0.55], at: [0, h + 0.001, d * 0.05], color: "#dfe7ec" },
    { shape: "cylinder", size: [0.025, 0.18, 0.025], at: [0, h + 0.09, -d * 0.35], color: METAL },
  ],
  washer: (w, d, h) => [
    { size: [w, h, d], at: [0, h / 2, 0], color: "#f4f4f4" },
    { size: [w * 0.55, w * 0.55, 0.02], at: [0, h * 0.45, d / 2 + 0.01], color: "#3c4048" },
    { size: [w * 0.42, w * 0.42, 0.025], at: [0, h * 0.45, d / 2 + 0.015], color: "#8fa4b3" },
    { size: [w * 0.9, 0.08, 0.01], at: [0, h * 0.9, d / 2 + 0.005], color: "#d5d8dc" },
  ],
  boiler: (w, d, h) => [
    { shape: "cylinder", size: [w, h, d], at: [0, h / 2, 0], color: "#f6f6f6" },
    ...[-1, 1].map<Part>((s) => ({ shape: "cylinder", size: [0.02, 0.1, 0.02], at: [s * 0.06, -0.05, 0], color: METAL })),
  ],
  bed: (w, d, h) => [
    { size: [w, h * 0.4, d], at: [0, h * 0.2, 0], color: WOOD },
    { size: [w, h, 0.08], at: [0, h / 2, -d / 2 + 0.04], color: WOOD_DARK },
    { size: [w * 0.95, h * 0.3, d * 0.93], at: [0, h * 0.53, d * 0.02], color: WHITE },
    { size: [w * 0.97, h * 0.12, d * 0.6], at: [0, h * 0.66, d * 0.18], color: "#aeb3c4" },
    ...[-1, 1].map<Part>((s) => ({
      size: [w * 0.38, h * 0.18, d * 0.18],
      at: [s * w * 0.23, h * 0.74, -d * 0.33],
      color: "#ffffff",
    })),
  ],
  bookshelf: (w, d, h) => {
    const t = 0.025;
    const rows = Math.max(2, Math.round(h / 0.36));
    const books = ["#8d5f5f", "#5f6f8d", "#7f8a6d", "#c9a96a", "#6d5f86"];
    return [
      ...[-1, 1].map<Part>((s) => ({ size: [t, h, d], at: [(s * (w - t)) / 2, h / 2, 0], color: WOOD })),
      { size: [w, h, t], at: [0, h / 2, -d / 2 + t / 2], color: WOOD_DARK },
      ...Array.from({ length: rows + 1 }, (_, i): Part => ({
        size: [w, t, d],
        at: [0, t / 2 + ((h - t) / rows) * i, 0],
        color: WOOD,
      })),
      ...Array.from({ length: rows }, (_, i): Part => {
        const bw = w * (0.35 + ((i * 7) % 5) * 0.08);
        const bh = ((h - t) / rows) * 0.65;
        return {
          size: [bw, bh, d * 0.7],
          at: [-w / 2 + t + bw / 2, t + ((h - t) / rows) * i + bh / 2, 0],
          color: books[i % books.length],
        };
      }),
    ];
  },
  "floor-lamp": (w, d, h) => [
    { shape: "cylinder", size: [w * 0.7, 0.03, d * 0.7], at: [0, 0.015, 0], color: METAL },
    { shape: "cylinder", size: [0.03, h * 0.82, 0.03], at: [0, h * 0.41, 0], color: METAL },
    { shape: "cylinder", size: [w, h * 0.2, d], at: [0, h * 0.9, 0], color: "#f3e6c8" },
  ],
  "ceiling-lamp": (w, d, h) => [
    { shape: "cylinder", size: [0.12, 0.03, 0.12], at: [0, h - 0.015, 0], color: WHITE },
    { shape: "cylinder", size: [0.015, h * 0.55, 0.015], at: [0, h - h * 0.275, 0], color: METAL },
    { shape: "cylinder", size: [w, h * 0.4, d], at: [0, h * 0.25, 0], color: "#f3e6c8" },
  ],
  "wall-lamp": (w, d, h) => [
    { size: [w * 0.45, h * 0.35, 0.03], at: [0, h * 0.45, -d / 2 + 0.015], color: METAL },
    { size: [0.02, 0.02, d * 0.5], at: [0, h * 0.45, -d / 4], color: METAL },
    { shape: "cylinder", size: [w, h * 0.55, d * 0.6], at: [0, h * 0.6, d * 0.15], color: "#f3e6c8" },
  ],
  socket: (w, d, h) => socketParts(w, d, h, 1),
  "socket-double": (w, d, h) => socketParts(w, d, h, 2),
  switch: (w, d, h) => [
    { size: [w, h, d * 0.5], at: [0, h / 2, -d / 4], color: WHITE },
    { size: [w * 0.55, h * 0.6, d * 0.3], at: [0, h / 2, d * 0.1], color: "#eceae6" },
  ],
  plant: (w, d, h) => [
    { shape: "cylinder", size: [w * 0.6, h * 0.28, d * 0.6], at: [0, h * 0.14, 0], color: "#c9bba8" },
    { shape: "cylinder", size: [0.04, h * 0.4, 0.04], at: [0, h * 0.4, 0], color: WOOD_DARK },
    { shape: "sphere", size: [w, h * 0.4, d], at: [0, h * 0.62, 0], color: "#5c7d4f" },
    { shape: "sphere", size: [w * 0.75, h * 0.38, d * 0.75], at: [0, h * 0.81, 0], color: "#6d9060" },
  ],
  painting: (w, d, h) => {
    const f = Math.min(0.04, w * 0.08, h * 0.08); // ширина рами
    const art = (x: number, y: number, pw: number, ph: number, color: string): Part => ({
      size: [pw * (w - f * 2), ph * (h - f * 2), 0.004],
      at: [x * (w - f * 2), f + y * (h - f * 2), d / 2 - 0.002],
      color,
    });
    return [
      { size: [w, h, d], at: [0, h / 2, 0], color: WOOD_DARK },
      { size: [w - f * 2, h - f * 2, 0.006], at: [0, h / 2, d / 2 - 0.005], color: "#f2ede4" },
      // Проста абстракція: кілька кольорових плям на полотні.
      art(-0.18, 0.12, 0.5, 0.55, "#c98b6b"),
      art(0.2, 0.45, 0.42, 0.42, "#6f8fa3"),
      art(-0.05, 0.62, 0.3, 0.22, "#d8b45c"),
    ];
  },
  curtains: (w, d, h) => {
    const rod = 0.025;
    const panel = Math.min(w * 0.32, 0.9); // ширина кожної зібраної штори
    const folds = Math.max(3, Math.round(panel / 0.09));
    const fold = panel / folds;
    const fabric = "#cbbfae";
    const drop = h - rod * 2;
    return [
      { size: [w, rod, rod], at: [0, h - rod / 2, 0], color: METAL },
      ...[-1, 1].flatMap((side) =>
        Array.from({ length: folds }, (_, i): Part => ({
          size: [fold * 1.15, drop, d * 0.35],
          at: [
            side * (w / 2 - panel + fold * (i + 0.5)),
            drop / 2,
            (i % 2 ? -1 : 1) * d * 0.12,
          ],
          color: i % 2 ? fabric : "#d6cbbb",
        })),
      ),
    ];
  },
  rug: (w, d, h) => [
    { size: [w, h, d], at: [0, h / 2, 0], color: "#d8cfc2" },
    { size: [w * 0.9, h, d * 0.86], at: [0, h / 2 + 0.002, 0], color: "#e6dfd4" },
  ],
};

const fallback = (w: number, d: number, h: number): Part[] => [
  { size: [w, h, d], at: [0, h / 2, 0], color: "#b9b6cf" },
];

/** Лиштва отвору без дверей: тонка рамка по краю, без порога внизу. */
/** Розетка: біла рамка, гнізда й по два отвори в кожному. */
function socketParts(w: number, d: number, h: number, count: number): Part[] {
  const parts: Part[] = [{ size: [w, h, d * 0.5], at: [0, h / 2, -d / 4], color: WHITE }];
  const step = w / count;
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + step * (i + 0.5);
    parts.push({ size: [step * 0.7, h * 0.7, 0.004], at: [x, h / 2, 0.002], color: "#eceae6" });
    for (const s of [-1, 1])
      parts.push({ size: [0.007, 0.007, 0.003], at: [x + s * 0.01, h / 2, 0.0045], color: "#3a3a3a" });
  }
  return parts;
}

const TRIM = "#f3efe8";

/** Обрамлення арки: стояки до початку вигину й дуга з коротких планок. */
function curvedParts(shape: ArchShape, w: number, h: number, wall: number): Part[] {
  const f = 0.035;
  const t = wall + 0.015;
  const spring = h - archRise(shape, w * 100, h * 100) / 100;
  const parts: Part[] = [-1, 1].map<Part>((s) => ({
    size: [f, spring, t],
    at: [(s * (w - f)) / 2, spring / 2, 0],
    color: TRIM,
  }));
  const pts = archProfile(shape, w * 100, h * 100).map((p) => ({ x: p.x / 100, y: p.y / 100 }));
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const turn = Math.atan2(q.y - p.y, q.x - p.x);
    // Планка лежить під кривою: зсуваємо її всередину отвору.
    const nx = Math.sin(turn);
    const ny = -Math.cos(turn);
    parts.push({
      size: [len + 0.01, f, t],
      at: [(p.x + q.x) / 2 + (nx * f) / 2, (p.y + q.y) / 2 + (ny * f) / 2, 0],
      color: TRIM,
      turn,
    });
  }
  return parts;
}

/** Портал: широке обрамлення з карнизом угорі й цоколями внизу. */
function portalParts(w: number, h: number, wall: number): Part[] {
  const f = 0.1;
  const t = wall + 0.06;
  return [
    ...[-1, 1].map<Part>((s) => ({ size: [f, h, t], at: [(s * (w + f)) / 2, h / 2, 0], color: TRIM })),
    { size: [w + 2 * f, f, t], at: [0, h + f / 2, 0], color: TRIM },
    { size: [w + 2 * f + 0.12, 0.08, t + 0.05], at: [0, h + f + 0.04, 0], color: TRIM },
    ...[-1, 1].map<Part>((s) => ({ size: [f + 0.04, 0.18, t + 0.03], at: [(s * (w + f)) / 2, 0.09, 0], color: "#e2dccf" })),
  ];
}

function archParts(w: number, h: number, sill: number, wall: number): Part[] {
  const f = 0.035;
  const t = wall + 0.015;
  const color = TRIM;
  const parts: Part[] = [
    ...[-1, 1].map<Part>((s) => ({ size: [f, h, t], at: [(s * (w - f)) / 2, h / 2, 0], color })),
    { size: [w, f, t], at: [0, h - f / 2, 0], color },
  ];
  // Отвір над підлогою (ніша, віконце) має й нижню грань.
  if (sill > 0) parts.push({ size: [w, f, t], at: [0, f / 2, 0], color });
  return parts;
}

/** Рама дверей чи вікна; центр унизу, z = 0 — середина стіни. */
function openingParts(kind: OpeningKind, w: number, h: number, flip: boolean, wall: number, sill: number, shape: ArchShape): Part[] {
  if (kind === "opening" && isCurved(shape)) return curvedParts(shape, w, h, wall);
  if (kind === "opening" && shape === "portal") return portalParts(w, h, wall);
  if (kind === "opening") return archParts(w, h, sill, wall);
  const f = 0.05;
  const t = wall + 0.02;
  const color = kind === "door" ? WOOD_DARK : "#f7f7f7";
  const frame: Part[] = [
    ...[-1, 1].map<Part>((s) => ({ size: [f, h, t], at: [(s * (w - f)) / 2, h / 2, 0], color })),
    { size: [w, f, t], at: [0, h - f / 2, 0], color },
  ];
  if (kind === "door") {
    const n = isDoubleDoor(w * 100) ? 2 : 1;
    const lw = (w - f * 2) / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + f + lw * (i + 0.5);
      // Ручка — з боку, протилежного петлям.
      const side = n === 2 ? (i === 0 ? 1 : -1) : flip ? -1 : 1;
      frame.push(
        { size: [lw * 0.985, h - f, 0.045], at: [x, (h - f) / 2, 0], color: WOOD },
        { size: [0.12, 0.02, 0.14], at: [x + side * (lw / 2 - 0.1), Math.min(1.02, h * 0.5), 0], color: METAL },
      );
    }
  } else {
    frame.push(
      { size: [w, f, t], at: [0, f / 2, 0], color },
      { size: [f, h, t * 0.7], at: [0, h / 2, 0], color },
      { size: [w, 0.03, wall + 0.16], at: [0, 0.015, 0.06], color: "#ffffff" },
    );
  }
  return frame;
}

export function openingGeometry(kind: OpeningKind, width: number, height: number, flip: boolean, wall: number, sill = 0, shape: ArchShape = "flat") {
  const low = kind === "opening" && sill > 0;
  return cached(`${kind}:${width}:${height}:${flip}:${wall}:${low}:${shape}`, () =>
    openingParts(kind, width / 100, height / 100, flip, wall, sill, shape),
  );
}

function partGeometry({ shape = "box", size: [w, h, d], at, color, turn }: Part) {
  let g: THREE.BufferGeometry;
  if (shape === "cylinder") g = new THREE.CylinderGeometry(0.5, 0.5, 1, 24).scale(w, h, d);
  else if (shape === "sphere") g = new THREE.SphereGeometry(0.5, 20, 14).scale(w, h, d);
  else {
    const r = Math.min(0.035, Math.min(w, h, d) * 0.3);
    g = new RoundedBoxGeometry(w, h, d, 2, r);
  }
  const flat = g.index ? g.toNonIndexed() : g;
  if (turn) flat.rotateZ(turn);
  flat.translate(...at);
  const c = new THREE.Color(color);
  const n = flat.getAttribute("position").count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return flat;
}

const cache = new Map<string, THREE.BufferGeometry>();
const CACHE_LIMIT = 200;

function cached(key: string, build: () => Part[]) {
  const hit = cache.get(key);
  if (hit) return hit;
  const merged = mergeGeometries(build().map(partGeometry));
  merged.computeBoundingSphere();
  // Старі записи просто забуваємо: ними ще може користуватися сцена.
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  cache.set(key, merged);
  return merged;
}

/** Габарити в сантиметрах; однакові моделі поділяють одну геометрію. */
export function furnitureGeometry(itemId: string, width: number, depth: number, height: number) {
  const model = modelOf(itemId);
  if (model.startsWith("upload:")) {
    const base = uploadedGeometry(model.slice("upload:".length));
    // Поки модель вантажиться, на її місці проста коробка.
    if (!base) return cached(`box:${width}:${depth}:${height}`, () => fallback(width / 100, depth / 100, height / 100));
    const key = `${model}:${width}:${depth}:${height}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const g = base.clone().scale(width / 100, height / 100, depth / 100);
    g.computeBoundingSphere();
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    cache.set(key, g);
    return g;
  }
  return cached(`${model}:${width}:${depth}:${height}`, () =>
    (BUILDERS[model] ?? fallback)(width / 100, depth / 100, height / 100),
  );
}

/** Абажур лампи (світиться сам) і точка, звідки йде світло; розміри в м. */
export interface Lamp {
  bulb: [number, number, number];
  shade: { size: [number, number, number]; at: [number, number, number] };
}

/** Для лампи — абажур і точка світла в локальних координатах моделі; інакше null. */
export function lampOf(itemId: string, w: number, d: number, h: number): Lamp | null {
  switch (modelOf(itemId)) {
    case "floor-lamp":
      return { bulb: [0, h * 0.86, 0], shade: { size: [w, h * 0.2, d], at: [0, h * 0.9, 0] } };
    case "ceiling-lamp":
      return { bulb: [0, h * 0.12, 0], shade: { size: [w, h * 0.4, d], at: [0, h * 0.25, 0] } };
    case "wall-lamp":
      return {
        bulb: [0, h * 0.5, d * 0.25],
        shade: { size: [w, h * 0.55, d * 0.6], at: [0, h * 0.6, d * 0.15] },
      };
    default:
      return null;
  }
}
