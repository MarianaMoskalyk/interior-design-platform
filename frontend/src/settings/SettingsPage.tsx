import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { ApiError } from "../api/client";
import AuthInput from "../pages/AuthInput";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  validateName,
  validatePasswordChange,
} from "../pages/authValidation";
import type { PasswordErrors, PasswordForm } from "../pages/authValidation";
import AppShell from "../projects/AppShell";
import { useCreateProject } from "../projects/useCreateProject";
import {
  changePassword,
  deleteAccount,
  noteAuthError,
  rename,
  useAuth,
} from "../store/auth";
import type { User } from "../store/auth";
import { Button, Modal } from "../ui";

const message = (e: unknown) => {
  noteAuthError(e);
  return e instanceof ApiError ? e.message : "Сталася помилка";
};

export default function SettingsPage() {
  const user = useAuth((s) => s.user);
  const [error, setError] = useState<string | null>(null);
  const showError = (e: unknown) => setError(message(e));
  const { busy, create } = useCreateProject(showError);
  return (
    <AppShell
      active="settings"
      search={null}
      isFirst={false}
      creating={busy}
      onCreate={create}
      onError={showError}
    >
      <h1 className="mb-6 text-[26px] lg:text-[30px] font-bold leading-tight">
        Налаштування
      </h1>
      {error && (
        <p role="alert" className="mb-4 text-[13px] text-danger">
          {error}
        </p>
      )}
      {user ? (
        <div className="max-w-[560px]">
          <Profile user={user} />
          <Password />
          <Removal />
        </div>
      ) : (
        <p role="alert" className="text-[14px]">
          Сервер недоступний. Оновіть сторінку трохи пізніше.
        </p>
      )}
    </AppShell>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-6 border-t border-line">
      <h2 className="mb-4 text-[17px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Результат дії: помилка або підтвердження. */
function Result({ error, done }: { error: string | null; done?: string | null }) {
  return (
    <>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <p role="status" className="text-[13px] text-accent-strong empty:hidden">
        {done}
      </p>
    </>
  );
}

function Profile({ user }: { user: User }) {
  const [name, setName] = useState(user.name);
  const [invalid, setInvalid] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = validateName(name);
    setInvalid(problem);
    setError(null);
    setDone(null);
    if (problem || busy) return;
    setBusy(true);
    try {
      await rename(name.trim());
      setName(name.trim());
      setDone("Ім'я збережено");
    } catch (err) {
      setError(message(err));
    }
    setBusy(false);
  };

  return (
    <Section title="Профіль">
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <AuthInput
          label="Ім'я"
          type="text"
          autoComplete="name"
          maxLength={100}
          value={name}
          error={invalid}
          onChange={(v) => {
            setName(v);
            setInvalid(undefined);
            setDone(null);
          }}
        />
        <div>
          <p className="mb-1 text-[13px] font-medium">Електронна пошта</p>
          <p className="text-[14px] text-ink-2 break-all">{user.email}</p>
        </div>
        <Result error={error} done={done} />
        <Button
          type="submit"
          variant="primary"
          disabled={busy || name.trim() === user.name}
          className="h-10 px-5"
        >
          Зберегти ім'я
        </Button>
      </form>
    </Section>
  );
}

const EMPTY: PasswordForm = { current: "", password: "", repeat: "" };

function Password() {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof PasswordForm) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((old) => ({ ...old, [key]: undefined }));
    setDone(null);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found = validatePasswordChange(form);
    setErrors(found);
    setError(null);
    setDone(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await changePassword(form.current, form.password);
      setForm(EMPTY);
      setDone("Пароль змінено. На інших пристроях потрібно увійти знову");
    } catch (err) {
      setError(message(err));
    }
    setBusy(false);
  };

  return (
    <Section title="Пароль">
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <AuthInput
          label="Поточний пароль"
          type="password"
          autoComplete="current-password"
          maxLength={PASSWORD_MAX}
          value={form.current}
          error={errors.current}
          onChange={set("current")}
        />
        <AuthInput
          label="Новий пароль"
          type="password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          value={form.password}
          error={errors.password}
          hint={`Щонайменше ${PASSWORD_MIN} символів`}
          onChange={set("password")}
        />
        <AuthInput
          label="Повторіть новий пароль"
          type="password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          value={form.repeat}
          error={errors.repeat}
          onChange={set("repeat")}
        />
        <Result error={error} done={done} />
        <Button type="submit" variant="primary" disabled={busy} className="h-10 px-5">
          Змінити пароль
        </Button>
      </form>
    </Section>
  );
}

function Removal() {
  const [open, setOpen] = useState(false);
  return (
    <Section title="Видалення акаунта">
      <p className="mb-4 text-[14px] leading-relaxed text-ink-2">
        Разом з акаунтом зникнуть усі ваші проєкти й посилання на них.
      </p>
      <Button onClick={() => setOpen(true)} className="h-10 px-5 text-danger!">
        Видалити акаунт
      </Button>
      {open && <RemovalDialog onClose={() => setOpen(false)} />}
    </Section>
  );
}

function RemovalDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [invalid, setInvalid] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!current) {
      setInvalid("Введіть поточний пароль");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(current);
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };

  return (
    <Modal title="Видалити акаунт?" onClose={onClose}>
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <p className="text-[14px]">
          Акаунт і всі проєкти буде видалено назавжди. Повернути їх не вийде.
        </p>
        <AuthInput
          label="Поточний пароль"
          type="password"
          autoComplete="current-password"
          maxLength={PASSWORD_MAX}
          value={current}
          error={invalid}
          onChange={(v) => {
            setCurrent(v);
            setInvalid(undefined);
          }}
        />
        <Result error={error} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Скасувати</Button>
          <Button type="submit" variant="danger" disabled={busy}>
            Видалити назавжди
          </Button>
        </div>
      </form>
    </Modal>
  );
}
