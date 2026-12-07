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
  if (model !== null && (typeof model !== 'string' || !MODEL.test(model)))
    fail('Модель: недопустиме значення');
  return {
    name: name(b.name),
    category,
    width: number(b.width, 'Ширина', min, 1000, 1),
    depth: number(b.depth, 'Глибина', 1, 1000, 1),
    height: number(b.height, 'Висота', min, 1000, 1),
    model_url: model,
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
