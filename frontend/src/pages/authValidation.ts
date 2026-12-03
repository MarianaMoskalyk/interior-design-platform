export interface AuthForm {
  name: string;
  email: string;
  password: string;
  repeat: string;
}
export type AuthErrors = Partial<Record<keyof AuthForm, string>>;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** Ті самі правила перевіряє сервер. */
export function validateAuth(f: AuthForm, isRegister: boolean): AuthErrors {
  const errors: AuthErrors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()))
    errors.email = "Введіть правильну електронну пошту";
  if (!f.password) errors.password = "Введіть пароль";
  if (!isRegister) return errors;
  if (!f.name.trim()) errors.name = "Введіть ім'я";
  if (
    f.password &&
    (f.password.length < PASSWORD_MIN || f.password.length > PASSWORD_MAX)
  )
    errors.password = `Пароль: від ${PASSWORD_MIN} до ${PASSWORD_MAX} символів`;
  if (f.repeat !== f.password) errors.repeat = "Паролі не збігаються";
  return errors;
}
