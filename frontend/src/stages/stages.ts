// Етапи ремонту: порядок робіт, тривалість і дати з даних проєкту.
// Норми виробітку — орієнтовні, для однієї бригади.
import type { SavedScene } from "../api/projectData";
import type { Surface } from "../calc/estimate";
import { isLamp } from "../drawings/sheets";
import { estimateScene, findMaterial } from "../editor/useEstimate";
import { modelOf } from "../store/catalog";
import type { Room } from "../store/roomStore";

export type StageId =
  | "prep"
  | "electric-rough"
  | "plumbing-rough"
  | "leveling"
  | "tile"
  | "ceiling"
  | "walls"
  | "floor"
  | "doors"
  | "electric-finish"
  | "fixtures"
  | "furniture"
  | "cleaning";

export interface Stage {
  id: StageId;
  title: string;
  /** Що саме зробити, коротко. */
  works: string[];
  /** Робочі дні. */
  days: number;
}

/** Що користувач зберігає про етапи. */
export interface StageProgress {
  /** Дата початку ремонту, «2026-12-14»; null — не задано. */
  start: string | null;
  done: StageId[];
}

export const EMPTY_PROGRESS: StageProgress = { start: null, done: [] };

const WET = new Set(["kitchen-sink", "bathtub", "shower", "toilet", "washbasin", "washer", "boiler"]);
const APPLIANCES = new Set(["stove", "fridge"]);
const WET_NAMES: Record<string, string> = {
  "kitchen-sink": "мийка",
  bathtub: "ванна",
  shower: "душ",
  toilet: "унітаз",
  washbasin: "умивальник",
  washer: "пральна машина",
  boiler: "бойлер",
};

/** Скільки м² чи штук за день; округлюємо вгору, щонайменше день. */
const NORM = {
  demolition: 15,
  leveling: 25,
  tile: 5,
  ceiling: 25,
  walls: 30,
  floor: 20,
  points: 12,
  pointsFinish: 25,
  doors: 3,
  fixtures: 4,
  furniture: 8,
};
const daysFor = (amount: number, perDay: number) => Math.max(1, Math.ceil(amount / perDay));

const m2 = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")} м²`;

const list = (names: string[]) => [...new Set(names)].join(", ");

/** Скільки разів трапляється кожна назва: «вимикач ×2». */
function counted(names: string[]) {
  const n = new Map<string, number>();
  for (const name of names) n.set(name, (n.get(name) ?? 0) + 1);
  return [...n].map(([name, k]) => (k > 1 ? `${name} ×${k}` : name)).join(", ");
}

export function buildStages(scene: SavedScene): Stage[] {
  const est = estimateScene(scene);
  const stages: Stage[] = [];
  const add = (id: StageId, title: string, works: string[], days: number) =>
    stages.push({ id, title, works, days });

  // Площа поверхні з вибраним матеріалом; with — додаткова умова на візерунок.
  const area = (surface: Surface, keep: (room: Room) => boolean = () => true) =>
    est.rooms.reduce((sum, { room, estimate }) => {
      const s = estimate.surfaces[surface];
      return room.surfaces[surface].materialId && s.included && keep(room) ? sum + s.area : sum;
    }, 0);
  const tiled = (room: Room, surface: Surface) =>
    findMaterial(room.surfaces[surface].materialId)?.pattern === "tile";
  const named = (surface: Surface, keep: (room: Room) => boolean) =>
    list(est.rooms.filter(({ room }) => room.surfaces[surface].materialId && keep(room)).map(({ room }) => room.name));

  const fresh = est.rooms.filter(({ room }) => room.renovation === "new");
  const fullArea = fresh.reduce((s, { estimate }) => s + estimate.surfaces.floor.area, 0);
  add(
    "prep",
    "Підготовка й демонтаж",
    [
      "Захистити вікна, двері й підлогу плівкою",
      fresh.length
        ? `Зняти старе оздоблення: ${list(fresh.map(({ room }) => room.name))}`
        : "Зняти старі шпалери й відклеєну фарбу там, де оновлюєте",
      "Вивезти сміття",
    ],
    daysFor(fullArea, NORM.demolition),
  );

  const objects = scene.objects;
  const model = (o: { itemId: string }) => modelOf(o.itemId);
  const sockets = objects.filter((o) => model(o).startsWith("socket")).length;
  const switches = objects.filter((o) => model(o) === "switch").length;
  const lamps = objects.filter(isLamp).length;
  const points = sockets + switches + lamps;
  if (points) {
    const what = [
      sockets && `розеток ${sockets}`,
      switches && `вимикачів ${switches}`,
      lamps && `світильників ${lamps}`,
    ].filter(Boolean);
    add(
      "electric-rough",
      "Електрика: кабелі",
      [`Штроби й кабелі до ${points} точок (${what.join(", ")})`, "Підрозетники й розподільчі коробки"],
      daysFor(points, NORM.points),
    );
  }

  const wet = objects.filter((o) => WET.has(model(o)));
  if (wet.length)
    add(
      "plumbing-rough",
      "Сантехніка: труби",
      [`Вода й каналізація до приладів: ${counted(wet.map((o) => WET_NAMES[model(o)]))}`, "Перевірити тиском, поки труби відкриті"],
      daysFor(wet.length, NORM.fixtures),
    );

  const leveling = fresh.reduce(
    (s, { estimate }) => s + (estimate.surfaces.putty.included ? estimate.surfaces.putty.area : 0),
    0,
  );
  if (leveling > 0)
    add(
      "leveling",
      "Вирівнювання стін і стелі",
      [`Ґрунтовка й шпаклівка: ${m2(leveling)}`, "Шліфування перед оздобленням"],
      daysFor(leveling, NORM.leveling) + 2, // ще два дні на висихання
    );

  const tileWalls = area("tile") + area("wall", (r) => tiled(r, "wall"));
  const tileFloor = area("floor", (r) => tiled(r, "floor"));
  if (tileWalls + tileFloor > 0)
    add(
      "tile",
      "Плитка",
      [
        tileWalls > 0 && `На стінах: ${m2(tileWalls)}`,
        tileFloor > 0 && `На підлозі: ${m2(tileFloor)} (${named("floor", (r) => tiled(r, "floor"))})`,
        "Затирка швів",
      ].filter((w): w is string => !!w),
      daysFor(tileWalls + tileFloor, NORM.tile),
    );

  const ceiling = area("ceiling");
  if (ceiling > 0)
    add("ceiling", "Стеля", [`Оздоблення стелі: ${m2(ceiling)}`], daysFor(ceiling, NORM.ceiling));

  const walls = area("wall", (r) => !tiled(r, "wall"));
  if (walls > 0)
    add(
      "walls",
      "Стіни: фарба чи шпалери",
      [
        `${m2(walls)}: ${list(
          est.rooms
            .filter(({ room }) => room.surfaces.wall.materialId && !tiled(room, "wall"))
            .map(({ room }) => findMaterial(room.surfaces.wall.materialId)!.name.toLocaleLowerCase("uk")),
        )}`,
      ],
      daysFor(walls, NORM.walls),
    );

  const floor = area("floor", (r) => !tiled(r, "floor"));
  if (floor > 0)
    add(
      "floor",
      "Підлога",
      [`${m2(floor)}: ${named("floor", (r) => !tiled(r, "floor"))}`],
      daysFor(floor, NORM.floor),
    );

  const doors = scene.openings.filter((o) => o.kind === "door").length;
  const board = area("baseboard");
  if (doors || board > 0)
    add(
      "doors",
      "Двері й плінтус",
      [
        doors > 0 && `Встановити двері: ${doors}`,
        board > 0 && `Плінтус: ${String(Math.round(board * 10) / 10).replace(".", ",")} м`,
      ].filter((w): w is string => !!w),
      daysFor(doors, NORM.doors),
    );

  if (points)
    add(
      "electric-finish",
      "Електрика: розетки й світло",
      ["Встановити розетки, вимикачі й світильники", "Перевірити кожну лінію"],
      daysFor(points, NORM.pointsFinish),
    );

  const devices = objects.filter((o) => WET.has(model(o)) || APPLIANCES.has(model(o)));
  if (devices.length)
    add(
      "fixtures",
      "Сантехніка й техніка",
      [`Під'єднати: ${counted(devices.map((o) => o.name.toLocaleLowerCase("uk")))}`],
      daysFor(devices.length, NORM.fixtures),
    );

  const furniture = objects.filter(
    (o) => !WET.has(model(o)) && !APPLIANCES.has(model(o)) && !isLamp(o) && !model(o).startsWith("socket") && model(o) !== "switch",
  );
  if (furniture.length)
    add(
      "furniture",
      "Меблі й декор",
      [`Зібрати й розставити: ${furniture.length} предм.`],
      daysFor(furniture.length, NORM.furniture),
    );

  add("cleaning", "Прибирання", ["Прибрати після ремонту, вимити вікна"], 1);
  return stages;
}

const DAY = 24 * 60 * 60 * 1000;

/** Дата «2026-12-14» у час опівночі UTC; неправильна — null. */
export function parseDay(text: string | null): number | null {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const t = Date.parse(`${text}T00:00:00Z`);
  return Number.isNaN(t) ? null : t;
}

export const formatDay = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Наступний робочий день (неділя — вихідний). */
const workday = (t: number) => (new Date(t).getUTCDay() === 0 ? t + DAY : t);

export interface ScheduledStage extends Stage {
  /** Перший і останній робочий день; null — дату початку не задано. */
  from: number | null;
  to: number | null;
  done: boolean;
}

/** Розклад: етапи йдуть один за одним, неділі пропускаємо. */
export function schedule(stages: Stage[], progress: StageProgress) {
  let day = parseDay(progress.start);
  if (day !== null) day = workday(day);
  const done = new Set(progress.done);
  const rows: ScheduledStage[] = stages.map((s) => {
    if (day === null) return { ...s, from: null, to: null, done: done.has(s.id) };
    const from = day;
    let to = from;
    for (let left = s.days - 1; left > 0; left--) to = workday(to + DAY);
    day = workday(to + DAY);
    return { ...s, from, to, done: done.has(s.id) };
  });
  const total = stages.reduce((n, s) => n + s.days, 0);
  const finished = rows.filter((r) => r.done).reduce((n, s) => n + s.days, 0);
  return { rows, total, finished, end: rows.at(-1)?.to ?? null };
}

/** Перевіряє збережений стан; невідомі етапи відкидає. */
export function parseProgress(raw: unknown): StageProgress {
  if (typeof raw !== "object" || raw === null) return EMPTY_PROGRESS;
  const r = raw as { start?: unknown; done?: unknown };
  const start = typeof r.start === "string" && parseDay(r.start) !== null ? r.start : null;
  const done = Array.isArray(r.done)
    ? (r.done.filter((d) => typeof d === "string") as StageId[])
    : [];
  return { start, done };
}
