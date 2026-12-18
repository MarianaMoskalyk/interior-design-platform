import { BadRequestException } from '@nestjs/common';

export const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

const field = (body: unknown, name: string): string => {
  const v = (body as Record<string, unknown> | null | undefined)?.[name];
  return typeof v === 'string' ? v.replaceAll('\0', '') : '';
};

function email(body: unknown) {
  const value = field(body, 'email').trim().toLowerCase();
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    throw new BadRequestException('Введіть правильну електронну пошту');
  return value;
}

export function parseLogin(body: unknown) {
  const password = field(body, 'password');
  if (!password) throw new BadRequestException('Введіть пароль');
  if (password.length > PASSWORD_MAX)
    throw new BadRequestException('Неправильна пошта або пароль');
  return { email: email(body), password };
}

export function parseName(body: unknown) {
  const name = field(body, 'name').trim();
  if (!name) throw new BadRequestException("Введіть ім'я");
  if (name.length > 100)
    throw new BadRequestException("Ім'я: не більше 100 символів");
  return name;
}

function newPassword(body: unknown) {
  const password = field(body, 'password');
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX)
    throw new BadRequestException(
      `Пароль: від ${PASSWORD_MIN} до ${PASSWORD_MAX} символів`,
    );
  return password;
}

export function parseRegister(body: unknown) {
  const name = parseName(body);
  const password = newPassword(body);
  return { name, email: email(body), password };
}

/** «Запам'ятати мене»: без поля сеанс зберігається, як і раніше. */
export const parseRemember = (body: unknown) =>
  (body as { remember?: unknown } | null | undefined)?.remember !== false;

/** Поточний пароль, щоб підтвердити важливу дію. */
export function parseCurrent(body: unknown) {
  const current = field(body, 'current');
  if (!current) throw new BadRequestException('Введіть поточний пароль');
  return current.slice(0, PASSWORD_MAX + 1);
}

export function parsePasswordChange(body: unknown) {
  return { current: parseCurrent(body), password: newPassword(body) };
}
