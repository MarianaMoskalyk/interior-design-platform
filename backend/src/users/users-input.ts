import { BadRequestException } from '@nestjs/common';

// Перевірка змін, які адміністратор вносить у чужий акаунт.
export interface UserPatch {
  role?: 'user' | 'admin';
  blocked?: boolean;
}

function fail(message: string): never {
  throw new BadRequestException(message);
}

export function parseUserPatch(body: unknown): UserPatch {
  if (typeof body !== 'object' || body === null || Array.isArray(body))
    fail('Неправильний формат запиту');
  const { role, blocked, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length) fail('Змінити можна лише роль і блокування');
  const patch: UserPatch = {};
  if (role !== undefined) {
    if (role !== 'user' && role !== 'admin') fail('Невідома роль');
    patch.role = role;
  }
  if (blocked !== undefined) {
    if (typeof blocked !== 'boolean') fail('Неправильне значення блокування');
    patch.blocked = blocked;
  }
  if (patch.role === undefined && patch.blocked === undefined)
    fail('Немає змін');
  return patch;
}

/** Рядок пошуку: обрізаний, не довший за 100 символів. */
export const parseQuery = (q: unknown) =>
  typeof q === 'string' ? q.replaceAll('\0', '').trim().slice(0, 100) : '';
