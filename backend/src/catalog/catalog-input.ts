import { BadRequestException } from '@nestjs/common';

// Перевірка даних, які вводить адміністратор.
const CATEGORIES = ['furniture', 'door', 'window', 'decor', 'opening'] as const;
const SURFACES = [
  'floor',
  'wall',
  'tile',
  'ceiling',
  'baseboard',
  'primer',
  'putty',
  'roof',
] as const;
const UNITS = ['m2', 'roll', 'liter', 'pack', 'piece'] as const;

/** Двері, вікна й отвори стоять у стіні, а не на підлозі. */
export const isOpeningCategory = (c: string) =>
  c === 'door' || c === 'window' || c === 'opening';
const MODEL = /^procedural:\/\/[\w-]{1,64}$/;
/** Завантажена модель: model://<uuid> із таблиці catalog_models. */
export const UPLOADED = /^model:\/\/([0-9a-f-]{36})$/;
/** Фото предмета: зменшене в браузері зображення, вбудоване в рядок. */
const PHOTO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const PHOTO_MAX = 400_000; // символів, ≈ 300 КБ
export const MODEL_MAX = 8 * 1024 * 1024; // байтів
const TEXTURE =
  /^procedural:\/\/(planks|parquet|tile|carpet|concrete|plain|wallpaper)\?colors=[0-9a-f]{6}(,[0-9a-f]{6}){0,7}$/i;

type Raw = Record<string, unknown>;

function fail(message: string): never {
  throw new BadRequestException(message);
}

function record(body: unknown): Raw {
  if (typeof body !== 'object' || body === null || Array.isArray(body))
    fail('Неправильний формат запиту');
  return body as Raw;
}

function name(value: unknown) {
  const text =
    typeof value === 'string' ? value.replaceAll('\0', '').trim() : '';
  if (!text) fail('Введіть назву');
  if (text.length > 100) fail('Назва: не більше 100 символів');
  return text;
}

function number(
  value: unknown,
  what: string,
  min: number,
  max: number,
  digits: number,
) {
  if (typeof value !== 'number' || !Number.isFinite(value))
    fail(`${what}: введіть число`);
  if (value < min || value > max) fail(`${what}: від ${min} до ${max}`);
  return Number(value.toFixed(digits));
}

function oneOf<T extends string>(
  value: unknown,
  what: string,
  options: readonly T[],
): T {
  if (!options.includes(value as T)) fail(`${what}: недопустиме значення`);
  return value as T;
}

export function parseCatalogItem(body: unknown) {
  const b = record(body);
  const category = oneOf(b.category, 'Категорія', CATEGORIES);
  const min = isOpeningCategory(category) ? 30 : 1;
  const model = b.model_url ?? null;
  if (
    model !== null &&
    (typeof model !== 'string' || !(MODEL.test(model) || UPLOADED.test(model)))
  )
    fail('Модель: недопустиме значення');
  if (typeof model === 'string' && UPLOADED.test(model) && isOpeningCategory(category))
    fail('Двері, вікна й отвори малюються самі, модель їм не потрібна');
  const icon = b.icon_url ?? null;
  if (
    icon !== null &&
    (typeof icon !== 'string' || icon.length > PHOTO_MAX || !PHOTO.test(icon))
  )
    fail('Фото: PNG, JPEG чи WebP до 300 КБ');
  return {
    name: name(b.name),
    category,
    width: number(b.width, 'Ширина', min, 1000, 1),
    depth: number(b.depth, 'Глибина', 1, 1000, 1),
    height: number(b.height, 'Висота', min, 1000, 1),
    model_url: model as string | null,
    icon_url: icon as string | null,
  };
}

export function parseMaterial(body: unknown) {
  const b = record(body);
  const unit = oneOf(b.unit, 'Одиниця', UNITS);
  const surface_type = oneOf(b.surface_type, 'Поверхня', SURFACES);
  // Плінтус купують планками, а штуки інших поверхонь не мають сенсу.
  if ((surface_type === 'baseboard') !== (unit === 'piece'))
    fail('Плінтус рахується штуками, інші поверхні — ні');
  if (typeof b.texture_url !== 'string' || !TEXTURE.test(b.texture_url))
    fail('Текстура: недопустиме значення');
  return {
    name: name(b.name),
    surface_type,
    unit,
    // Квадратний метр завжди покриває один квадратний метр. У плінтуса
    // покриття — довжина планки в метрах.
    coverage_per_unit:
      unit === 'm2'
        ? 1
        : number(b.coverage_per_unit, 'Покриття', 0.01, 10_000, 2),
    price_per_unit:
      b.price_per_unit === null || b.price_per_unit === undefined
        ? null
        : number(b.price_per_unit, 'Ціна', 0, 1_000_000, 2),
    texture_url: b.texture_url,
  };
}

/** Файл .glb: заголовок glTF 2.0 і довжина, що збігається з розміром файлу. */
export function parseModelFile(body: unknown): Buffer {
  const b = record(body);
  if (typeof b.data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.data))
    fail('Очікується файл .glb');
  const data = Buffer.from(b.data, 'base64');
  if (data.length > MODEL_MAX)
    fail(`Модель завелика: до ${MODEL_MAX / 1024 / 1024} МБ`);
  if (
    data.length < 20 ||
    data.toString('ascii', 0, 4) !== 'glTF' ||
    data.readUInt32LE(4) !== 2 ||
    data.readUInt32LE(8) !== data.length
  )
    fail('Це не файл glTF 2.0 (.glb). Збережіть модель у форматі GLB');
  return data;
}
