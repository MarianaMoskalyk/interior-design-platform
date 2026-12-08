import { BadRequestException } from '@nestjs/common';

/** Етап ремонту; власні етапи людина задає сама. */
export interface Stage {
  id: string;
  title: string;
  works: string[];
  /** Робочі дні. */
  days: number;
}

/** Стан етапів ремонту: дата початку, виконані етапи, власний список і вихідні. */
export interface StageProgress {
  /** «2026-12-14»; null — не задано. */
  start: string | null;
  done: string[];
  /** null — етапи складає шаблон із проєкту. */
  list: Stage[] | null;
  weekend: 'sun' | 'sat-sun';
}

const MAX_DONE = 50;
export const STAGE_LIMITS = { stages: 40, title: 80, works: 15, work: 200, days: 365 };
const ID = /^[a-z0-9-]{1,40}$/;
const FIELDS = ['start', 'done', 'list', 'weekend'];

const fail = (message: string): never => {
  throw new BadRequestException(message);
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function parseStage(raw: unknown, n: number): Stage {
  const at = `Етап ${n}`;
  if (!isObject(raw)) return fail(`${at}: очікується об’єкт`);
  const extra = Object.keys(raw).find((k) => !['id', 'title', 'works', 'days'].includes(k));
  if (extra) fail(`${at}: зайве поле ${extra}`);
  const { id, title, works, days } = raw;
  if (typeof id !== 'string' || !ID.test(id)) fail(`${at}: неправильний id`);
  const name = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() : '';
  if (!name || name.length > STAGE_LIMITS.title)
    fail(`${at}: назва від 1 до ${STAGE_LIMITS.title} символів`);
  if (
    typeof days !== 'number' ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > STAGE_LIMITS.days
  )
    fail(`${at}: днів — ціле число від 1 до ${STAGE_LIMITS.days}`);
  if (!Array.isArray(works) || works.length > STAGE_LIMITS.works)
    fail(`${at}: до ${STAGE_LIMITS.works} робіт`);
  const list = (works as unknown[]).map((w) => {
    if (typeof w !== 'string' || w.length > STAGE_LIMITS.work)
      fail(`${at}: робота — рядок до ${STAGE_LIMITS.work} символів`);
    return (w as string).trim();
  });
  return { id: id as string, title: name, works: list.filter(Boolean), days: days as number };
}

export function parseStages(body: unknown): StageProgress {
  if (!isObject(body)) return fail('Очікується об’єкт етапів');
  const b = body;
  const extra = Object.keys(b).find((k) => !FIELDS.includes(k));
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
    if (typeof id !== 'string' || !ID.test(id)) fail('Невідомий етап');
  const rawList = b.list ?? null;
  let list: Stage[] | null = null;
  if (rawList !== null) {
    if (!Array.isArray(rawList) || rawList.length > STAGE_LIMITS.stages)
      fail(`list: список до ${STAGE_LIMITS.stages} етапів або null`);
    list = (rawList as unknown[]).map((s, i) => parseStage(s, i + 1));
    if (new Set(list.map((s) => s.id)).size !== list.length) fail('Етапи повторюються');
  }
  const weekend = b.weekend ?? 'sun';
  if (weekend !== 'sun' && weekend !== 'sat-sun')
    fail('weekend: «sun» або «sat-sun»');
  return {
    start: start as string | null,
    done: [...new Set(done as string[])],
    list,
    weekend: weekend as StageProgress['weekend'],
  };
}
