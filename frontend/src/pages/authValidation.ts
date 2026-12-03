export interface AuthForm {
  name: string;
  email: string;
  password: string;
  repeat: string;
}
export type AuthErrors = Partial<Record<keyof AuthForm, string>>;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const LENGTH = `Пароль: від ${PASSWORD_MIN} до ${PASSWORD_MAX} символів`;
const badLength = (p: string) =>
  p.length < PASSWORD_MIN || p.length > PASSWORD_MAX;

export const validateName = (name: string) =>
  name.trim() ? undefined : "Введіть ім'я";

export interface PasswordForm {
  current: string;
  password: string;
  repeat: string;
}
export type PasswordErrors = Partial<Record<keyof PasswordForm, string>>;

export function validatePasswordChange(f: PasswordForm): PasswordErrors {
  const errors: PasswordErrors = {};
  if (!f.current) errors.current = "Введіть поточний пароль";
  if (badLength(f.password)) errors.password = LENGTH;
  if (f.repeat !== f.password) errors.repeat = "Паролі не збігаються";
  return errors;
}

/** Ті самі правила перевіряє сервер. */
export function validateAuth(f: AuthForm, isRegister: boolean): AuthErrors {
  const errors: AuthErrors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()))
    errors.email = "Введіть правильну електронну пошту";
  if (!f.password) errors.password = "Введіть пароль";
  if (!isRegister) return errors;
  const name = validateName(f.name);
  if (name) errors.name = name;
  if (f.password && badLength(f.password)) errors.password = LENGTH;
  if (f.repeat !== f.password) errors.repeat = "Паролі не збігаються";
  return errors;
}
