// Етапи ремонту: порядок робіт, тривалість і дати з даних проєкту.
// Шаблон складаємо з проєкту за нормами виробітку бригади з двох майстрів;
// далі людина може змінити будь-який етап, додати свій чи прибрати зайвий.
import type { SavedScene } from "../api/projectData";
import type { Surface } from "../calc/estimate";
import { isLamp } from "../drawings/sheets";
import { estimateScene, findMaterial } from "../editor/useEstimate";
import { modelOf } from "../store/catalog";
import type { Room } from "../store/roomStore";

/** Етапи шаблону мають сталі id, власні — «custom-…». */
export type StageId = string;

export interface Stage {
  id: StageId;
  title: string;
  /** Що саме зробити, коротко. */
  works: string[];
  /** Робочі дні. */
  days: number;
  /** Скільки з них — висихання: від кількості майстрів не залежить. */
  wait?: number;
  /** Обсяг роботи в днях для бригади з двох, дробовий; з нього рахуємо дні для іншої бригади. */
  work?: number;
}

/** Вихідні: лише неділя чи субота й неділя. */
export type Weekend = "sun" | "sat-sun";

/** Що користувач зберігає про етапи. */
export interface StageProgress {
  /** Дата початку ремонту, «2026-12-14»; null — не задано. */
  start: string | null;
  done: StageId[];
  /** Етапи, змінені вручну; null — шаблон із проєкту. */
  list: Stage[] | null;
  weekend: Weekend;
  /** Майстрів у бригаді. */
  crew: number;
}

/** Норми виробітку нижче — для бригади з двох майстрів. */
export const BASE_CREW = 2;

export const EMPTY_PROGRESS: StageProgress = {
  start: null,
  done: [],
  list: null,
  weekend: "sun",
  crew: BASE_CREW,
};

export const LIMITS = { stages: 40, title: 80, works: 15, work: 200, days: 365, crew: 10 };

/** Етапи проєкту: змінені вручну або шаблон для вибраної бригади. */
export const stagesOf = (scene: SavedScene, progress: Pick<StageProgress, "list" | "crew">) =>
  progress.list ?? buildStages(scene, progress.crew);

/** Днів на етап: роботу ділимо між майстрами, висихання не скоротити. */
export const stageDays = (work: number, wait: number, crew: number) =>
  Math.min(LIMITS.days, Math.max(1, Math.ceil((work * BASE_CREW) / crew - 1e-9)) + wait);

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Обсяг роботи етапу, якому людина задала days днів для бригади з crew майстрів. */
export const workOf = (days: number, wait: number, crew: number) =>
  round2(((days - wait) * crew) / BASE_CREW);

/** Власні етапи для іншої бригади; обсяг роботи не змінюється, тож туди й назад — без втрат. */
export function rescale(list: Stage[], from: number, to: number): Stage[] {
  return list.map((s) => {
    const wait = Math.min(s.wait ?? 0, s.days - 1);
    const work = s.work ?? workOf(s.days, wait, from);
    return { ...s, work, days: stageDays(work, wait, to) };
  });
}

/** Новий порожній етап з id, якого ще немає в списку. */
export function newStage(list: Stage[]): Stage {
  const taken = new Set(list.map((s) => s.id));
  let n = 1;
  while (taken.has(`custom-${n}`)) n++;
  return { id: `custom-${n}`, title: "Новий етап", works: [], days: 1 };
}

/** Переставляє етап на крок вгору (-1) чи вниз (1). */
export function moveStage(list: Stage[], id: StageId, step: -1 | 1): Stage[] {
  const i = list.findIndex((s) => s.id === id);
  const j = i + step;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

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

/**
 * Скільки м², метрів чи штук бригада з двох майстрів робить за день.
 * Орієнтир — середні норми виробітку з прайсів київських бригад.
 */
const NORM = {
  demolition: 12,
  screed: 40,
  /** Штукатурка й шпаклівка в кілька шарів. */
  leveling: 12,
  tileWall: 4,
  tileFloor: 7,
  /** Фарбування стелі у два шари. */
  ceiling: 20,
  paint: 25,
  wallpaper: 20,
  laminate: 20,
  parquet: 10,
  carpet: 30,
  microcement: 6,
  points: 8,
  pointsFinish: 20,
  doors: 2,
  baseboard: 40,
  fixtures: 3,
  furniture: 8,
};
/** Підлога за візерунком матеріалу. */
const FLOOR_NORM: Record<string, number> = {
  planks: NORM.laminate,
  parquet: NORM.parquet,
  carpet: NORM.carpet,
  concrete: NORM.microcement,
};

const m2 = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")} м²`;

const list = (names: string[]) => [...new Set(names)].join(", ");

/** Скільки разів трапляється кожна назва: «вимикач ×2». */
function counted(names: string[]) {
  const n = new Map<string, number>();
  for (const name of names) n.set(name, (n.get(name) ?? 0) + 1);
  return [...n].map(([name, k]) => (k > 1 ? `${name} ×${k}` : name)).join(", ");
}

export function buildStages(scene: SavedScene, crew = BASE_CREW): Stage[] {
  const est = estimateScene(scene);
  const stages: Stage[] = [];
  /** work — днів роботи для бригади з двох; wait — днів на висихання; min — щонайменше днів роботи для двох. */
  const add = (
    id: StageId,
    title: string,
    works: string[],
    work: number,
    { wait = 0, min = 1 }: { wait?: number; min?: number } = {},
  ) => {
    const base = round2(Math.max(work, min));
    stages.push({ id, title, works, days: stageDays(base, wait, crew), work: base, ...(wait > 0 && { wait }) });
  };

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
    fullArea / NORM.demolition,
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
      [
        `Штроби й кабелі до ${points} точок (${what.join(", ")})`,
        "Підрозетники, розподільчі коробки, окремі лінії на кухню й ванну",
      ],
      points / NORM.points,
      { min: 2 },
    );
  }

  const wet = objects.filter((o) => WET.has(model(o)));
  if (wet.length)
    add(
      "plumbing-rough",
      "Сантехніка: труби",
      [`Вода й каналізація до приладів: ${counted(wet.map((o) => WET_NAMES[model(o)]))}`, "Перевірити тиском, поки труби відкриті"],
      wet.length / NORM.fixtures,
      { min: 2 },
    );

  if (fullArea > 0)
    add(
      "screed",
      "Стяжка підлоги",
      [
        `Напівсуха стяжка: ${m2(fullArea)}`,
        "Ходити можна через 1–2 дні; покриття класти через 2–3 тижні, поки йдуть роботи на стінах",
      ],
      fullArea / NORM.screed,
      { wait: 1 },
    );

  const leveling = fresh.reduce(
    (s, { estimate }) => s + (estimate.surfaces.putty.included ? estimate.surfaces.putty.area : 0),
    0,
  );
  if (leveling > 0)
    add(
      "leveling",
      "Вирівнювання стін і стелі",
      [
        `Ґрунтовка, штукатурка по маяках і шпаклівка: ${m2(leveling)}`,
        "Шліфування перед оздобленням",
      ],
      leveling / NORM.leveling,
      { wait: 3 }, // висихання між шарами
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
        "Затирка швів наступного дня",
      ].filter((w): w is string => !!w),
      tileWalls / NORM.tileWall + tileFloor / NORM.tileFloor,
      { wait: 1 }, // затирка наступного дня
    );

  const ceiling = area("ceiling");
  if (ceiling > 0)
    add("ceiling", "Стеля", [`Оздоблення стелі: ${m2(ceiling)}`, "Фарба у два шари з висиханням між ними"], ceiling / NORM.ceiling);

  const papered = (r: Room) => findMaterial(r.surfaces.wall.materialId)?.pattern === "wallpaper";
  const walls = area("wall", (r) => !tiled(r, "wall"));
  const paper = area("wall", papered);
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
      // Фарба у два шари: ще день на висихання.
      paper / NORM.wallpaper + (walls - paper) / NORM.paint,
      { wait: walls > paper ? 1 : 0 },
    );

  const floor = area("floor", (r) => !tiled(r, "floor"));
  // Кожне покриття — своя норма: паркет удвічі довше за ламінат.
  const floorDays = est.rooms.reduce((sum, { room, estimate }) => {
    const m = findMaterial(room.surfaces.floor.materialId);
    const s = estimate.surfaces.floor;
    if (!m || !s.included || m.pattern === "tile") return sum;
    return sum + s.area / (FLOOR_NORM[m.pattern] ?? NORM.laminate);
  }, 0);
  if (floor > 0)
    add(
      "floor",
      "Підлога",
      [`${m2(floor)}: ${named("floor", (r) => !tiled(r, "floor"))}`, "Підкладка й покриття"],
      floorDays,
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
      doors / NORM.doors + board / NORM.baseboard,
    );

  if (points)
    add(
      "electric-finish",
      "Електрика: розетки й світло",
      ["Встановити розетки, вимикачі й світильники", "Перевірити кожну лінію"],
      points / NORM.pointsFinish,
    );

  const devices = objects.filter((o) => WET.has(model(o)) || APPLIANCES.has(model(o)));
  if (devices.length)
    add(
      "fixtures",
      "Сантехніка й техніка",
      [`Під'єднати: ${counted(devices.map((o) => o.name.toLocaleLowerCase("uk")))}`],
      devices.length / NORM.fixtures,
    );

  const furniture = objects.filter(
    (o) => !WET.has(model(o)) && !APPLIANCES.has(model(o)) && !isLamp(o) && !model(o).startsWith("socket") && model(o) !== "switch",
  );
  if (furniture.length)
    add(
      "furniture",
      "Меблі й декор",
      [`Зібрати й розставити: ${furniture.length} предм.`],
      furniture.length / NORM.furniture,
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

/** Найближчий робочий день, починаючи з t. */
function workday(t: number, weekend: Weekend) {
  for (;;) {
    const d = new Date(t).getUTCDay();
    if (d !== 0 && !(d === 6 && weekend === "sat-sun")) return t;
    t += DAY;
  }
}

export interface ScheduledStage extends Stage {
  /** Перший і останній робочий день; null — дату початку не задано. */
  from: number | null;
  to: number | null;
  done: boolean;
}

/** Розклад: етапи йдуть один за одним, вихідні пропускаємо. */
export function schedule(stages: Stage[], progress: Pick<StageProgress, "start" | "done"> & { weekend?: Weekend }) {
  const weekend = progress.weekend ?? "sun";
  let day = parseDay(progress.start);
  if (day !== null) day = workday(day, weekend);
  const done = new Set(progress.done);
  const rows: ScheduledStage[] = stages.map((s) => {
    if (day === null) return { ...s, from: null, to: null, done: done.has(s.id) };
    const from = day;
    let to = from;
    for (let left = s.days - 1; left > 0; left--) to = workday(to + DAY, weekend);
    day = workday(to + DAY, weekend);
    return { ...s, from, to, done: done.has(s.id) };
  });
  const total = stages.reduce((n, s) => n + s.days, 0);
  const finished = rows.filter((r) => r.done).reduce((n, s) => n + s.days, 0);
  return { rows, total, finished, end: rows.at(-1)?.to ?? null };
}

const ID = /^[a-z0-9-]{1,40}$/;

/** Один етап зі збереженого списку; пошкоджений — null. */
function parseStage(raw: unknown): Stage | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === "string" ? r.title.trim().slice(0, LIMITS.title) : "";
  if (typeof r.id !== "string" || !ID.test(r.id) || !title) return null;
  if (typeof r.days !== "number" || !Number.isInteger(r.days) || r.days < 1 || r.days > LIMITS.days) return null;
  const works = Array.isArray(r.works)
    ? r.works
        .filter((w): w is string => typeof w === "string" && !!w.trim())
        .map((w) => w.trim().slice(0, LIMITS.work))
        .slice(0, LIMITS.works)
    : [];
  const wait = r.wait;
  const waitOk = typeof wait === "number" && Number.isInteger(wait) && wait > 0 && wait < r.days;
  const work = r.work;
  const workOk = typeof work === "number" && Number.isFinite(work) && work > 0 && work <= LIMITS.days * LIMITS.crew;
  return { id: r.id, title, works, days: r.days, ...(waitOk && { wait }), ...(workOk && { work: round2(work) }) };
}

/** Перевіряє збережений стан; пошкоджене відкидає. */
export function parseProgress(raw: unknown): StageProgress {
  if (typeof raw !== "object" || raw === null) return EMPTY_PROGRESS;
  const r = raw as { start?: unknown; done?: unknown; list?: unknown; weekend?: unknown; crew?: unknown };
  const start = typeof r.start === "string" && parseDay(r.start) !== null ? r.start : null;
  const done = Array.isArray(r.done)
    ? (r.done.filter((d) => typeof d === "string") as StageId[])
    : [];
  let list: Stage[] | null = null;
  if (Array.isArray(r.list)) {
    const seen = new Set<string>();
    list = r.list
      .map(parseStage)
      .filter((s): s is Stage => !!s && !seen.has(s.id) && !!seen.add(s.id))
      .slice(0, LIMITS.stages);
  }
  const weekend: Weekend = r.weekend === "sat-sun" ? "sat-sun" : "sun";
  const crew =
    typeof r.crew === "number" && Number.isInteger(r.crew) && r.crew >= 1 && r.crew <= LIMITS.crew
      ? r.crew
      : BASE_CREW;
  return { start, done, list, weekend, crew };
}
