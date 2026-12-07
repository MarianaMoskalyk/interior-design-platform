import { BadRequestException } from '@nestjs/common';

export interface CommentInput {
  author: string;
  text: string;
  /** Кімната, про яку коментар; null — про весь проєкт. */
  room_id: string | null;
}

export const MAX_AUTHOR = 60;
export const MAX_TEXT = 1000;

const fail = (message: string): never => {
  throw new BadRequestException(message);
};

const object = (body: unknown) =>
  typeof body === 'object' && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : fail('Очікується об’єкт');

/** Без керівних символів; кілька пробілів поспіль — один. */
const clean = (v: string) =>
  v
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export function parseComment(body: unknown): CommentInput {
  const b = object(body);
  const extra = Object.keys(b).find(
    (k) => k !== 'author' && k !== 'text' && k !== 'room_id',
  );
  if (extra) fail(`Зайве поле: ${extra}`);
  if (typeof b.author !== 'string') return fail('Вкажіть ім’я');
  if (typeof b.text !== 'string') return fail('Напишіть коментар');
  const author = clean(b.author.replace(/\s+/g, ' '));
  const text = clean(b.text);
  if (!author) fail('Вкажіть ім’я');
  if (author.length > MAX_AUTHOR) fail(`Ім’я — до ${MAX_AUTHOR} символів`);
  if (!text) fail('Напишіть коментар');
  if (text.length > MAX_TEXT) fail(`Коментар — до ${MAX_TEXT} символів`);
  const room = b.room_id ?? null;
  if (room !== null && (typeof room !== 'string' || !/^[\w-]{1,64}$/.test(room)))
    fail('Невідома кімната');
  return { author, text, room_id: room as string | null };
}

export function parseResolved(body: unknown): boolean {
  const b = object(body);
  if (Object.keys(b).length !== 1 || typeof b.resolved !== 'boolean')
    return fail('Вкажіть resolved: true або false');
  return b.resolved;
}
