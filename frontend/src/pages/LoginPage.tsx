import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { ArrowRight, LockKeyhole, Mail, User } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ApiError } from "../api/client";
import { login, register, useAuth } from "../store/auth";
import background from "../assets/auth/background.webp";
import { Logo } from "../ui";
import AuthInput from "./AuthInput";
import { AppleIcon, GoogleIcon } from "./BrandIcons";
import { PASSWORD_MAX, PASSWORD_MIN, validateAuth } from "./authValidation";
import type { AuthErrors, AuthForm } from "./authValidation";

type Mode = "login" | "register";

/** Пояснення біля кнопки, за якою ще немає функції на сервері. */
interface Notice {
  at: "forgot" | "social";
  text: string;
}

const EMPTY: AuthForm = { name: "", email: "", password: "", repeat: "" };

export default function LoginPage() {
  const status = useAuth((s) => s.status);
  const { state } = useLocation() as {
    state: { from?: string; mode?: Mode } | null;
  };
  const [mode, setMode] = useState<Mode>(state?.mode ?? "login");
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<AuthErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const isRegister = mode === "register";

  useEffect(() => {
    if (Object.keys(errors).length)
      formRef.current
        ?.querySelector<HTMLInputElement>('[aria-invalid="true"]')
        ?.focus();
  }, [errors]);

  // Після входу повертаємо туди, куди людина хотіла потрапити.
  if (status === "user")
    return <Navigate to={state?.from ?? "/dashboard"} replace />;

  const set = (key: keyof AuthForm) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((old) => ({ ...old, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFailure(null);
    setNotice(null);
    const found = validateAuth(form, isRegister);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (isRegister)
        await register(form.name.trim(), form.email.trim(), form.password);
      else await login(form.email.trim(), form.password, remember);
    } catch (err) {
      setFailure(err instanceof ApiError ? err.message : "Сталася помилка");
      setBusy(false);
    }
  };

  const switchTo = (next: Mode) => {
    setMode(next);
    setErrors({});
    setFailure(null);
    setNotice(null);
  };

  const tab = (value: Mode, label: string, width: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => switchTo(value)}
      className={`-mb-px h-11 border-b-2 text-[15px] transition-colors ${width} ${
        mode === value
          ? "border-lp-accent font-semibold text-lp-accent-strong"
          : "border-transparent font-medium text-lp-text/80 hover:text-lp-heading"
      }`}
    >
      {label}
    </button>
  );

  const social = (name: string, icon: ReactNode) => (
    <button
      type="button"
      onClick={() =>
        setNotice({
          at: "social",
          text: `Вхід через ${name} ще не підключено. Скористайтеся електронною поштою.`,
        })
      }
      className="w-full h-10 flex items-center justify-center gap-3 rounded-full border border-lp-line text-[13px] font-medium text-lp-heading transition-colors hover:bg-lp-accent-soft"
    >
      {icon}
      Продовжити з {name}
    </button>
  );

  const note = (at: Notice["at"]) =>
    notice?.at === at && (
      <p className="px-3 py-2 rounded-control bg-lp-accent-soft text-[13px] text-lp-heading">
        {notice.text}
      </p>
    );

  return (
    <div className="relative h-full bg-lp-bg-2 text-lp-heading font-display">
      <img
        src={background}
        alt=""
        className="absolute inset-0 size-full object-cover"
      />
      <div className="relative h-full overflow-y-auto">
        <main className="min-h-full flex items-center justify-center px-4 py-6">
          <section className="w-full max-w-[496px] px-5 sm:px-12 pt-7 pb-8 rounded-[20px] bg-white/90 shadow-lp backdrop-blur-md">
            <Link to="/" className="mx-auto mb-5 w-fit block text-[22px]">
              <Logo size={44} />
            </Link>
            <div
              role="group"
              aria-label="Вхід чи реєстрація"
              className="mb-7 flex justify-between border-b border-lp-line"
            >
              {tab("login", "Увійти", "w-[37%]")}
              {tab("register", "Зареєструватися", "w-1/2")}
            </div>
            <h1 className="mb-2 text-[24px] sm:text-[26px] leading-tight font-bold tracking-tight">
              {isRegister ? "Створіть акаунт" : "Раді бачити вас знову!"}
            </h1>
            <p className="mb-5 max-w-[250px] text-[14px] leading-normal text-lp-text">
              {isRegister
                ? "Зареєструйтеся, щоб почати свій перший проєкт."
                : "Увійдіть, щоб продовжити роботу з вашим проєктом."}
            </p>
            <form
              ref={formRef}
              noValidate
              onSubmit={(e) => void submit(e)}
              className="space-y-3"
            >
              {isRegister && (
                <AuthInput
                  label="Ім'я"
                  icon={<User size={18} />}
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  value={form.name}
                  error={errors.name}
                  onChange={set("name")}
                />
              )}
              <AuthInput
                label="Електронна пошта"
                icon={<Mail size={18} />}
                type="email"
                autoComplete="email"
                maxLength={254}
                value={form.email}
                error={errors.email}
                onChange={set("email")}
              />
              <AuthInput
                label="Пароль"
                icon={<LockKeyhole size={18} />}
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                maxLength={PASSWORD_MAX}
                value={form.password}
                error={errors.password}
                hint={
                  isRegister ? `Щонайменше ${PASSWORD_MIN} символів` : undefined
                }
                onChange={set("password")}
              />
              {isRegister ? (
                <AuthInput
                  label="Повторіть пароль"
                  icon={<LockKeyhole size={18} />}
                  type="password"
                  autoComplete="new-password"
                  maxLength={PASSWORD_MAX}
                  value={form.repeat}
                  error={errors.repeat}
                  onChange={set("repeat")}
                />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-1 text-[13px] font-medium">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="size-[18px] accent-lp-accent cursor-pointer"
                    />
                    Запам’ятати мене
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setNotice({
                        at: "forgot",
                        text: "Відновлення пароля ще не підключено.",
                      })
                    }
                    className="text-lp-accent-strong hover:underline"
                  >
                    Забули пароль?
                  </button>
                </div>
              )}
              <div role="status">{note("forgot")}</div>
              {failure && (
                <p
                  role="alert"
                  className="px-3 py-2 rounded-control border border-danger/40 bg-danger-soft text-[13px] text-danger"
                >
                  {failure}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 flex items-center justify-center gap-2 rounded-full bg-lp-accent text-[14px] font-semibold text-white transition-colors enabled:hover:bg-lp-accent-strong disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {busy ? (
                  "Зачекайте…"
                ) : (
                  <>
                    {isRegister ? "Зареєструватися" : "Увійти"}
                    <ArrowRight size={16} aria-hidden />
                  </>
                )}
              </button>
            </form>
            <div className="my-4 flex items-center gap-4 text-[13px] text-lp-text">
              <span aria-hidden className="h-px flex-1 bg-lp-line" />
              або
              <span aria-hidden className="h-px flex-1 bg-lp-line" />
            </div>
            <div className="space-y-2.5">
              {social("Google", <GoogleIcon />)}
              {social("Apple", <AppleIcon />)}
              <div role="status">{note("social")}</div>
            </div>
            <p className="mt-6 text-center text-[13px] text-lp-text">
              {isRegister ? "Вже маєте акаунт?" : "Ще не маєте акаунта?"}{" "}
              <button
                type="button"
                onClick={() => switchTo(isRegister ? "login" : "register")}
                className="font-semibold text-lp-accent-strong hover:underline"
              >
                {isRegister ? "Увійти" : "Зареєструватися"}
              </button>
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
