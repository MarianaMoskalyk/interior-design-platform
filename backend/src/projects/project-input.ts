import { BadRequestException } from '@nestjs/common';

// Перевірка проєкту перед записом у базу. Зайві поля відкидаємо.
export const SURFACES = ['floor', 'wall', 'ceiling'] as const;
export type Surface = (typeof SURFACES)[number];
const WALLS = ['north', 'east', 'south', 'west'] as const;

const MAX_ITEMS = 500;
const ROOM_MIN = 1;
const ROOM_MAX = 20;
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

function roomSize(value: unknown, what: string) {
  const n = number(value, what, ROOM_MIN, ROOM_MAX);
  return Math.round(n * 100) / 100;
}

function sceneObject(value: unknown, length: number, width: number) {
  const o = record(value, 'Об’єкт');
  return {
    id: id(o.id, 'Об’єкт'),
    itemId: id(o.itemId, 'Об’єкт каталогу'),
    name: text(o.name, 'Назва об’єкта', 100),
    x: number(o.x, 'Положення X', -EPS, length * 100 + EPS),
    y: number(o.y, 'Положення Y', -EPS, width * 100 + EPS),
    rotation: number(o.rotation, 'Поворот', 0, 360),
    width: number(o.width, 'Ширина об’єкта', 1, 2000),
    depth: number(o.depth, 'Глибина об’єкта', 1, 2000),
    height: number(o.height, 'Висота об’єкта', 1, 2000),
  };
}

function opening(value: unknown, length: number, width: number, height: number) {
  const o = record(value, 'Двері чи вікно');
  const wall = oneOf(o.wall, 'Стіна', WALLS);
  const wallCm = (wall === 'north' || wall === 'south' ? length : width) * 100;
  const w = number(o.width, 'Ширина прорізу', 1, wallCm + EPS);
  const h = number(o.height, 'Висота прорізу', 1, height * 100 + EPS);
  if (typeof o.flip !== 'boolean') fail('Відкривання: так або ні');
  return {
    id: id(o.id, 'Двері чи вікно'),
    itemId: id(o.itemId, 'Двері чи вікно'),
    name: text(o.name, 'Назва', 100),
    kind: oneOf(o.kind, 'Тип прорізу', ['door', 'window'] as const),
    wall,
    offset: number(o.offset, 'Проріз виходить за стіну', w / 2 - EPS, wallCm - w / 2 + EPS),
    width: w,
    height: h,
    sill: number(o.sill, 'Висота від підлоги', 0, height * 100 - h + EPS),
    flip: o.flip,
  };
}

function materialEntry(value: unknown) {
  const m = record(value, 'Матеріал');
  return {
    surface_type: oneOf(m.surface_type, 'Поверхня', SURFACES),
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
  const room_length = roomSize(b.room_length, 'Довжина кімнати');
  const room_width = roomSize(b.room_width, 'Ширина кімнати');
  const room_height = roomSize(b.room_height, 'Висота кімнати');

  const scene = record(b.scene_data, 'Сцена');
  if (scene.version !== 1) fail('Сцена: невідома версія');
  const objects = list(scene.objects, 'Об’єкти').map((o) =>
    sceneObject(o, room_length, room_width),
  );
  const openings = list(scene.openings, 'Двері й вікна').map((o) =>
    opening(o, room_length, room_width, room_height),
  );
  noRepeats([...objects, ...openings].map((o) => o.id), 'Ідентифікатори');

  const rawColors = record(scene.colors, 'Кольори');
  const colors = {} as Record<Surface, string>;
  for (const s of SURFACES) {
    const c = rawColors[s];
    if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c))
      fail('Колір: формат #rrggbb');
    colors[s] = c;
  }

  const materials = list(b.materials, 'Матеріали').map(materialEntry);
  noRepeats(materials.map((m) => m.surface_type), 'Матеріали поверхонь');

  return {
    name: text(b.name, 'Назва проєкту', 100),
    room_length,
    room_width,
    room_height,
    scene_data: { version: 1, objects, openings, colors },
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
