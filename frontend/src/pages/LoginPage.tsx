import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Eye, EyeOff, House } from "lucide-react";
import { ApiError } from "../api/client";
import { login, register, useAuth } from "../store/auth";
import { Button, IconButton, Segmented } from "../ui";
import { PASSWORD_MAX, PASSWORD_MIN, validateAuth } from "./authValidation";
import type { AuthErrors, AuthForm } from "./authValidation";

type Mode = "login" | "register";

const EMPTY: AuthForm = { name: "", email: "", password: "", repeat: "" };

interface InputProps {
  label: string;
  type: "text" | "email" | "password";
  autoComplete: string;
  maxLength: number;
  value: string;
  error?: string;
  hint?: string;
  onChange: (value: string) => void;
}

function Input({ label, type, error, hint, onChange, ...rest }: InputProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const secret = type === "password";
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="block mb-1.5 text-[13px] font-medium">
        {label}
      </label>
      <div
        className={`h-11 flex items-center rounded-control border bg-surface focus-within:border-accent ${
          error ? "border-danger" : "border-line"
        }`}
      >
        <input
          id={id}
          {...rest}
          type={secret && shown ? "text" : type}
          aria-invalid={!!error}
          aria-describedby={note ? `${id}-note` : undefined}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 min-w-0 h-full px-3 bg-transparent text-[14px] outline-none"
        />
        {secret && (
          <IconButton
            label={shown ? "Сховати пароль" : "Показати пароль"}
            onClick={() => setShown((v) => !v)}
          >
            {shown ? <EyeOff size={17} /> : <Eye size={17} />}
          </IconButton>
        )}
      </div>
      {note && (
        <p
          id={`${id}-note`}
          className={`mt-1 text-[12px] ${error ? "text-danger" : "text-ink-2"}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export default function LoginPage() {
  const status = useAuth((s) => s.status);
  const { state } = useLocation() as {
    state: { from?: string; mode?: Mode } | null;
  };
  const [mode, setMode] = useState<Mode>(state?.mode ?? "login");
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<AuthErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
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
    const found = validateAuth(form, isRegister);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (isRegister)
        await register(form.name.trim(), form.email.trim(), form.password);
      else await login(form.email.trim(), form.password);
    } catch (err) {
      setFailure(err instanceof ApiError ? err.message : "Сталася помилка");
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-canvas text-ink font-sans">
      <main className="min-h-full flex flex-col items-center justify-center px-4 py-8">
        <Link
          to="/"
          className="mb-6 flex items-center gap-2.5 text-[18px] font-bold"
        >
          <House size={26} className="text-accent" />
          RoomPlan AI
        </Link>
        <section className="w-full max-w-[400px] p-6 rounded-panel border border-line bg-surface">
          <h1 className="mb-4 text-[20px] font-semibold">
            {isRegister ? "Створення акаунта" : "Вхід"}
          </h1>
          <Segmented
            label="Вхід чи реєстрація"
            value={mode}
            onChange={(next) => {
              setMode(next);
              setErrors({});
              setFailure(null);
            }}
            className="mb-5"
            options={[
              { value: "login", label: "Вхід" },
              { value: "register", label: "Реєстрація" },
            ]}
          />
          <form
            ref={formRef}
            noValidate
            onSubmit={(e) => void submit(e)}
            className="space-y-4"
          >
            {isRegister && (
              <Input
                label="Ім'я"
                type="text"
                autoComplete="name"
                maxLength={100}
                value={form.name}
                error={errors.name}
                onChange={set("name")}
              />
            )}
            <Input
              label="Електронна пошта"
              type="email"
              autoComplete="email"
              maxLength={254}
              value={form.email}
              error={errors.email}
              onChange={set("email")}
            />
            <Input
              label="Пароль"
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
            {isRegister && (
              <Input
                label="Повторіть пароль"
                type="password"
                autoComplete="new-password"
                maxLength={PASSWORD_MAX}
                value={form.repeat}
                error={errors.repeat}
                onChange={set("repeat")}
              />
            )}
            {failure && (
              <p
                role="alert"
                className="px-3 py-2 rounded-control border border-danger/40 bg-danger-soft text-[13px] text-danger"
              >
                {failure}
              </p>
            )}
            <Button
              type="submit"
              variant="primary"
              disabled={busy}
              className="w-full h-11"
            >
              {busy
                ? "Зачекайте…"
                : isRegister
                  ? "Створити акаунт"
                  : "Увійти"}
            </Button>
          </form>
        </section>
      </main>
    </div>
  );
}
