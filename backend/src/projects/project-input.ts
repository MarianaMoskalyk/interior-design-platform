import { BadRequestException } from '@nestjs/common';
import {
  LIMITS,
  bounds,
  distance,
  edge,
  roomsGap,
  shapeProblem,
  signedArea,
} from './room-geometry.js';
import type { Point } from './room-geometry.js';

// Перевірка проєкту перед записом у базу. Зайві поля відкидаємо.
/** Поверхні з кольором у 3D. */
export const SURFACES = ['floor', 'wall', 'tile', 'ceiling', 'baseboard'] as const;
export type Surface = (typeof SURFACES)[number];
/** Поверхні, яким призначають матеріал: ще й підготовка під оздоблення. */
const ROOM_SURFACES = [...SURFACES, 'primer', 'putty'] as const;
export const MATERIAL_SURFACES = [...ROOM_SURFACES, 'roof'] as const;
/** Матеріал покрівлі прив’язано не до кімнати, а до даху. */
export const ROOF_ID = 'roof';
const MAX_COATS = 4;

const MAX_ITEMS = 500;
const ROOM_MIN = 1;
const ROOM_MAX = 20;
const COORD_MAX = 100_000;
const EPS = 0.1; // см, запас на округлення

function fail(message: string): never {
  throw new BadRequestException(message);
}

function record(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    fail(`${what}: очікується об'єкт`);
  return value as Record<string, unknown>;
}

function list(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) fail(`${what}: очікується список`);
  if (value.length > MAX_ITEMS) fail(`${what}: не більше ${MAX_ITEMS}`);
  return value;
}

function number(value: unknown, what: string, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value))
    fail(`${what}: очікується число`);
  if (value < min || value > max) fail(`${what}: від ${min} до ${max}`);
  return value;
}

function text(value: unknown, what: string, max: number) {
  if (typeof value !== 'string') fail(`${what}: очікується текст`);
  // eslint-disable-next-line no-control-regex
  const clean = value.replace(/\u0000/g, '').trim();
  if (!clean) fail(`${what}: заповніть поле`);
  if (clean.length > max) fail(`${what}: не більше ${max} символів`);
  return clean;
}

function id(value: unknown, what: string) {
  if (typeof value !== 'string' || !/^[\w-]{1,64}$/.test(value))
    fail(`${what}: неправильний ідентифікатор`);
  return value;
}

function oneOf<T extends string>(
  value: unknown,
  what: string,
  options: readonly T[],
): T {
  if (!options.includes(value as T)) fail(`${what}: недопустиме значення`);
  return value as T;
}

function parseColors(value: unknown) {
  const raw = record(value, 'Кольори');
  const colors = {} as Partial<Record<Surface, string>>;
  for (const s of SURFACES) {
    const c = raw[s];
    // Колір плінтуса з'явився пізніше: у старих проєктах його немає.
    // Кольори плінтуса й плитки з'явилися пізніше: у старих проєктах їх немає.
    if ((s === 'baseboard' || s === 'tile') && c === undefined) continue;
    if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c))
      fail('Колір: формат #rrggbb');
    colors[s] = c;
  }
  return colors;
}

/** Шари й ділянки поверхонь; звичайні значення клієнт не надсилає. */
function parseWork(value: unknown, edges: number) {
  if (value === undefined) return undefined;
  const w = record(value, 'Обсяг робіт');
  const work: {
    renovation?: 'new';
    surfaces?: Partial<
      Record<string, { coats?: number; walls?: number[]; area?: number; band?: { from: number; to: number }; rapport?: number }>
    >;
  } = {};
  if (w.renovation !== undefined)
    work.renovation = oneOf(w.renovation, 'Вид ремонту', ['new'] as const);
  if (w.surfaces !== undefined) {
    const raw = record(w.surfaces, 'Обсяг робіт');
    const surfaces: NonNullable<typeof work.surfaces> = {};
    for (const [key, v] of Object.entries(raw)) {
      const s = oneOf(key, 'Поверхня', ROOM_SURFACES);
      const item = record(v, 'Обсяг робіт');
      const out: NonNullable<typeof work.surfaces>[string] = {};
      if (item.coats !== undefined) {
        out.coats = number(item.coats, 'Кількість шарів', 1, MAX_COATS);
        if (!Number.isInteger(out.coats)) fail('Кількість шарів: ціле число');
      }
      if (item.walls !== undefined) {
        if (s !== 'wall' && s !== 'tile')
          fail('Окремі стіни можна вибрати лише для стін');
        const walls = list(item.walls, 'Вибрані стіни').map((e) =>
          number(e, 'Номер стіни', 0, edges - 1),
        );
        if (!walls.length || walls.some((e) => !Number.isInteger(e)))
          fail('Вибрані стіни: потрібні номери стін');
        out.walls = [...new Set(walls)];
      }
      if (item.area !== undefined)
        out.area = number(item.area, 'Площа ділянки', 0.01, 100_000);
      if (item.band !== undefined) {
        // Смуга плитки по висоті: фартух, стіни ванної.
        if (s !== 'tile') fail('Смуга по висоті — лише для плитки на стінах');
        const band = record(item.band, 'Смуга плитки');
        const from = number(band.from, 'Плитка від', 0, 2000);
        const to = number(band.to, 'Плитка до', 0, 2000);
        if (to <= from) fail('Смуга плитки: верх має бути вище низу');
        out.band = { from, to };
      }
      if (item.rapport !== undefined) {
        // Крок малюнка шпалер, см.
        if (s !== 'wall') fail('Рапорт — лише для шпалер на стінах');
        out.rapport = number(item.rapport, 'Рапорт', 0, 150);
      }
      surfaces[s] = out;
    }
    work.surfaces = surfaces;
  }
  return work;
}

const MAX_FLOORS = 6;

/** Дах над верхнім поверхом; без поля — будинку без даху. */
function parseRoof(value: unknown) {
  if (value === undefined) return undefined;
  const r = record(value, 'Дах');
  const color = text(r.color, 'Колір даху', 7);
  if (!/^#[0-9a-f]{6}$/i.test(color)) fail('Колір даху: очікується #rrggbb');
  return {
    kind: oneOf(r.kind, 'Вид даху', ['flat', 'gable'] as const),
    pitch: number(r.pitch, 'Кут схилу', 10, 50),
    overhang: number(r.overhang, 'Звис даху', 0, 100),
    color,
  };
}

/** Межа зображення підкладки, символів data:-адреси (≈1 МБ файлу). */
const MAX_UNDERLAY = 1_400_000;
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;

/** Фото чи PDF плану під кресленням: щонайбільше одне на поверх. */
function parseUnderlays(value: unknown, floors: { id: string }[] | undefined) {
  if (value === undefined) return undefined;
  const raw = list(value, 'Підкладки');
  const out = raw.map((u) => {
    const r = record(u, 'Підкладка');
    const floor = id(r.floor, 'Поверх підкладки');
    if (!floors?.some((f) => f.id === floor))
      fail('Підкладка: немає такого поверху');
    if (typeof r.src !== 'string' || r.src.length > MAX_UNDERLAY || !JPEG.test(r.src))
      fail('Підкладка: потрібне зображення JPEG до 1 МБ');
    return {
      floor,
      src: r.src,
      x: number(r.x, 'Підкладка', -100_000, 100_000),
      y: number(r.y, 'Підкладка', -100_000, 100_000),
      width: number(r.width, 'Ширина підкладки', 10, 100_000),
      height: number(r.height, 'Висота підкладки', 10, 100_000),
      opacity: number(r.opacity, 'Прозорість підкладки', 0.1, 1),
    };
  });
  noRepeats(out.map((u) => u.floor), 'Підкладки поверхів');
  return out.length ? out : undefined;
}

/** Поверхи знизу вгору; без списку — один поверх, як у старих проєктах. */
function parseFloors(value: unknown) {
  if (value === undefined) return undefined;
  const raw = list(value, 'Поверхи');
  if (!raw.length || raw.length > MAX_FLOORS)
    fail(`Поверхів має бути від 1 до ${MAX_FLOORS}`);
  const floors = raw.map((f) => {
    const r = record(f, 'Поверх');
    return { id: id(r.id, 'Поверх'), name: text(r.name, 'Назва поверху', 30) };
  });
  noRepeats(floors.map((f) => f.id), 'Поверхи');
  return floors;
}
type Floor = { id: string; name: string };

/** Поверх кімнати чи об’єкта; без позначки — перший. */
function floorOf(value: unknown, floors: Floor[] | undefined) {
  if (value === undefined) return floors?.[0].id;
  const floor = id(value, 'Поверх');
  if (!floors?.some((f) => f.id === floor)) fail('Немає такого поверху');
  return floor;
}

function parseRoom(value: unknown, floors: Floor[] | undefined) {
  const r = record(value, 'Кімната');
  if (!Array.isArray(r.points) || r.points.length > LIMITS.points)
    fail(`Кутів у кімнаті має бути від 3 до ${LIMITS.points}`);
  const points = (r.points as unknown[]).map((p): Point => {
    const { x, y } = record(p, 'Кут кімнати');
    return {
      x: number(x, 'Кут кімнати', -COORD_MAX, COORD_MAX),
      y: number(y, 'Кут кімнати', -COORD_MAX, COORD_MAX),
    };
  });
  const problem = shapeProblem(points);
  if (problem) fail(problem);
  // Порядок кутів визначає, з якого боку стіни кімната.
  if (signedArea(points) < 0) fail('Кути кімнати: неправильний порядок');
  const height = number(r.height, 'Висота кімнати', ROOM_MIN, ROOM_MAX);
  return {
    id: id(r.id, 'Кімната'),
    name: text(r.name, 'Назва кімнати', 50),
    height: Math.round(height * 100) / 100,
    points,
    colors: parseColors(r.colors),
    work: parseWork(r.work, points.length),
    ...(floors && { floor: floorOf(r.floor, floors) }),
  };
}
type Room = ReturnType<typeof parseRoom>;

function parseRooms(value: unknown, floors: Floor[] | undefined) {
  const raw = list(value, 'Кімнати');
  if (raw.length > LIMITS.rooms * MAX_FLOORS) fail('Забагато кімнат');
  const rooms = raw.map((r) => parseRoom(r, floors));
  noRepeats(rooms.map((r) => r.id), 'Кімнати');
  // Кожен поверх — окремий план.
  for (const floor of floors ?? [undefined]) {
    const own = rooms.filter((r) => r.floor === floor?.id);
    if (!own.length || own.length > LIMITS.rooms)
      fail(`Кімнат на поверсі має бути від 1 до ${LIMITS.rooms}`);
    const b = bounds(own);
    if (Math.max(b.maxX - b.minX, b.maxY - b.minY) > LIMITS.planMax + EPS)
      fail(`План має бути не більший за ${LIMITS.planMax / 100} м`);
    for (let i = 0; i < own.length; i++)
      for (let j = i + 1; j < own.length; j++)
        if (roomsGap(own[i].points, own[j].points) < LIMITS.gap - 0.5)
          fail(`«${own[i].name}» і «${own[j].name}» стоять занадто близько`);
  }
  return rooms;
}

function sceneObject(value: unknown, rooms: Room[], floors: Floor[] | undefined) {
  const o = record(value, 'Об’єкт');
  const x = number(o.x, 'Положення X', -COORD_MAX, COORD_MAX);
  const y = number(o.y, 'Положення Y', -COORD_MAX, COORD_MAX);
  const floor = floorOf(o.floor, floors);
  if (
    !rooms.some(
      (r) => r.floor === floor && distance(r.points, { x, y }) <= 1,
    )
  )
    fail('Об’єкт стоїть поза кімнатами');
  return {
    id: id(o.id, 'Об’єкт'),
    itemId: id(o.itemId, 'Об’єкт каталогу'),
    name: text(o.name, 'Назва об’єкта', 100),
    x,
    y,
    rotation: number(o.rotation, 'Поворот', 0, 360),
    width: number(o.width, 'Ширина об’єкта', 1, 2000),
    depth: number(o.depth, 'Глибина об’єкта', 1, 2000),
    height: number(o.height, 'Висота об’єкта', 1, 2000),
    // Картини й штори висять на стіні; у меблів поля немає.
    ...(o.elevation !== undefined && {
      elevation: number(o.elevation, 'Висота від підлоги', 0, 2000),
    }),
    ...(floor !== undefined && { floor }),
  };
}

function opening(value: unknown, rooms: Room[]) {
  const o = record(value, 'Проріз');
  const room = rooms.find((r) => r.id === o.roomId);
  if (!room) fail('Проріз: немає такої кімнати');
  const n = number(o.edge, 'Стіна', 0, room.points.length - 1);
  if (!Number.isInteger(n)) fail('Стіна: очікується ціле число');
  const wallCm = edge(room.points, n).length;
  const high = room.height * 100;
  const w = number(o.width, 'Ширина прорізу', 1, wallCm + EPS);
  const h = number(o.height, 'Висота прорізу', 1, high + EPS);
  if (typeof o.flip !== 'boolean') fail('Відкривання: так або ні');
  return {
    id: id(o.id, 'Проріз'),
    itemId: id(o.itemId, 'Проріз'),
    name: text(o.name, 'Назва', 100),
    kind: oneOf(o.kind, 'Тип прорізу', ['door', 'window', 'opening'] as const),
    roomId: room.id,
    edge: n,
    offset: number(o.offset, 'Проріз виходить за стіну', w / 2 - EPS, wallCm - w / 2 + EPS),
    width: w,
    height: h,
    sill: number(o.sill, 'Висота від підлоги', 0, high - h + EPS),
    flip: o.flip,
  };
}

function materialEntry(value: unknown) {
  const m = record(value, 'Матеріал');
  return {
    room_id: id(m.room_id, 'Кімната матеріалу'),
    surface_type: oneOf(m.surface_type, 'Поверхня', MATERIAL_SURFACES),
    material_id: id(m.material_id, 'Матеріал'),
    custom_price:
      m.custom_price === null || m.custom_price === undefined
        ? null
        : Math.round(number(m.custom_price, 'Ціна', 0, 1_000_000) * 100) / 100,
  };
}

function noRepeats(values: string[], what: string) {
  if (new Set(values).size !== values.length) fail(`${what}: є повтори`);
}

export const parseProjectName = (body: unknown) =>
  text(record(body, 'Проєкт').name, 'Назва проєкту', 100);

export function parseProjectInput(body: unknown) {
  const b = record(body, 'Проєкт');
  const scene = record(b.scene_data, 'Сцена');
  if (scene.version !== 2)
    fail('Сцена: інша версія. Оновіть сторінку редактора');
  const floors = parseFloors(scene.floors);
  const roof = parseRoof(scene.roof);
  const underlays = parseUnderlays(scene.underlays, floors);
  const rooms = parseRooms(scene.rooms, floors);
  const objects = list(scene.objects, 'Об’єкти').map((o) =>
    sceneObject(o, rooms, floors),
  );
  const openings = list(scene.openings, 'Прорізи').map((o) =>
    opening(o, rooms),
  );
  noRepeats([...objects, ...openings].map((o) => o.id), 'Ідентифікатори');

  const materials = list(b.materials, 'Матеріали').map(materialEntry);
  noRepeats(
    materials.map((m) => `${m.room_id}:${m.surface_type}`),
    'Матеріали поверхонь',
  );
  for (const m of materials) {
    // Покрівля — лише для даху, і в даху немає інших поверхонь.
    const forRoof = m.room_id === ROOF_ID;
    if (forRoof !== (m.surface_type === 'roof'))
      fail('Покрівля: лише для даху');
    if (forRoof ? !roof : !rooms.some((r) => r.id === m.room_id))
      fail(forRoof ? 'Покрівля: у проєкті немає даху' : 'Матеріал: немає такої кімнати');
  }

  // Габарити рахуємо самі, щоб вони завжди відповідали кімнатам.
  const ground = rooms.filter((r) => r.floor === floors?.[0].id);
  const size = bounds(ground);
  const metres = (cm: number) => Math.round(cm) / 100;
  return {
    name: text(b.name, 'Назва проєкту', 100),
    room_length: metres(size.maxX - size.minX),
    room_width: metres(size.maxY - size.minY),
    room_height: Math.max(...ground.map((r) => r.height)),
    scene_data: {
      version: 2 as const,
      ...(floors && { floors }),
      ...(roof && { roof }),
      ...(underlays && { underlays }),
      rooms,
      objects,
      openings,
    },
    materials,
  };
}

export type ProjectInput = ReturnType<typeof parseProjectInput>;

export function parseShare(body: unknown): boolean {
  const on = (body as { is_shared?: unknown } | null)?.is_shared;
  if (typeof on !== 'boolean')
    throw new BadRequestException('Вкажіть is_shared: true або false');
  return on;
}
