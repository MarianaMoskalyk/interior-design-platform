import { BadRequestException } from '@nestjs/common';

/** Стан етапів ремонту: дата початку й виконані етапи. */
export interface StageProgress {
  /** «2026-12-14»; null — не задано. */
  start: string | null;
  done: string[];
}

const MAX_DONE = 50;

const fail = (message: string): never => {
  throw new BadRequestException(message);
};

export function parseStages(body: unknown): StageProgress {
  if (typeof body !== 'object' || body === null || Array.isArray(body))
    return fail('Очікується об’єкт етапів');
  const b = body as Record<string, unknown>;
  const extra = Object.keys(b).find((k) => k !== 'start' && k !== 'done');
  if (extra) fail(`Зайве поле: ${extra}`);
  const start = b.start ?? null;
  if (
    start !== null &&
    (typeof start !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
      Number.isNaN(Date.parse(`${start}T00:00:00Z`)))
  )
    fail('Дата початку: рядок «РРРР-ММ-ДД» або null');
  const done = b.done ?? [];
  if (!Array.isArray(done) || done.length > MAX_DONE)
    return fail(`done: список до ${MAX_DONE} етапів`);
  for (const id of done)
    if (typeof id !== 'string' || !/^[a-z-]{1,40}$/.test(id))
      fail('Невідомий етап');
  return { start: start as string | null, done: [...new Set(done as string[])] };
}
