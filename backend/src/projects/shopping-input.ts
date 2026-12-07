import { BadRequestException } from '@nestjs/common';

/** Покупки проєкту: бюджет і позначки «куплено» з цінами предметів. */
export interface Shopping {
  /** Скільки готові витратити, грн; null — бюджет не задано. */
  budget: number | null;
  /** Рядок списку за ключем: ціна за штуку (для меблів) і чи вже куплено. */
  entries: Record<string, { price: number | null; bought: boolean }>;
}

const MAX_ENTRIES = 2000;
const MAX_KEY = 300;
const MAX_MONEY = 100_000_000;

const fail = (message: string): never => {
  throw new BadRequestException(message);
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function money(v: unknown, what: string): number | null {
  if (v === null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > MAX_MONEY)
    fail(`${what}: число від 0 до ${MAX_MONEY} або null`);
  return Math.round((v as number) * 100) / 100;
}

export function parseShopping(body: unknown): Shopping {
  if (!isObject(body)) return fail('Очікується об’єкт покупок');
  const extra = Object.keys(body).find((k) => k !== 'budget' && k !== 'entries');
  if (extra) fail(`Зайве поле: ${extra}`);
  const budget = money(body.budget ?? null, 'Бюджет');
  const raw = body.entries ?? {};
  if (!isObject(raw)) return fail('entries має бути об’єктом');
  const keys = Object.keys(raw);
  if (keys.length > MAX_ENTRIES) fail(`Не більше ${MAX_ENTRIES} рядків`);
  const entries: Shopping['entries'] = {};
  for (const key of keys) {
    if (!key || key.length > MAX_KEY) fail('Задовгий ключ рядка');
    const e = raw[key];
    if (!isObject(e)) return fail('Рядок покупок має бути об’єктом');
    const bad = Object.keys(e).find((k) => k !== 'price' && k !== 'bought');
    if (bad) fail(`Зайве поле рядка: ${bad}`);
    if (typeof e.bought !== 'boolean') fail('bought має бути true або false');
    entries[key] = { price: money(e.price ?? null, 'Ціна'), bought: e.bought as boolean };
  }
  return { budget, entries };
}
