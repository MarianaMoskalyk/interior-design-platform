import { useEffect, useState } from "react";
import { Lock, LockOpen, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { ApiError, api } from "../api/client";
import { noteAuthError, useAuth } from "../store/auth";
import { Button, IconButton, Modal } from "../ui";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  blocked: boolean;
  created_at: string;
  projects: number;
}

/** Фільтр списку: усі, за роллю або лише заблоковані. */
export const USER_FILTERS: Record<string, string> = {
  admin: "Адміністратори",
  user: "Користувачі",
  blocked: "Заблоковані",
};

export const matchesFilter = (u: AdminUser, filter: string) =>
  filter === "all" ||
  (filter === "blocked" ? u.blocked : u.role === filter);

type Action = "role" | "block" | "delete";

/** Що саме станеться, коли адміністратор натисне кнопку. */
export function describeAction(u: AdminUser, action: Action) {
  if (action === "delete")
    return {
      title: "Видалити користувача?",
      text: `Акаунт ${u.email} і всі його проєкти (${u.projects}) буде видалено назавжди.`,
      button: "Видалити",
    };
  if (action === "role")
    return u.role === "admin"
      ? {
          title: "Забрати права адміністратора?",
          text: `${u.name} більше не зможе змінювати каталог і керувати користувачами.`,
          button: "Забрати права",
        }
      : {
          title: "Зробити адміністратором?",
          text: `${u.name} зможе змінювати каталог і керувати іншими користувачами.`,
          button: "Зробити адміністратором",
        };
  return u.blocked
    ? {
        title: "Розблокувати користувача?",
        text: `${u.name} знову зможе входити й працювати з проєктами.`,
        button: "Розблокувати",
      }
    : {
        title: "Заблокувати користувача?",
        text: `${u.name} одразу вийде з акаунта й не зможе увійти. Проєкти залишаться.`,
        button: "Заблокувати",
      };
}

const date = (iso: string) => new Date(iso).toLocaleDateString("uk-UA");

export default function UsersTab({
  query,
  filter,
}: {
  query: string;
  filter: string;
}) {
  const me = useAuth((s) => s.user);
  const [rows, setRows] = useState<AdminUser[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [confirm, setConfirm] = useState<{ user: AdminUser; action: Action } | null>(null);

  // Шукає сервер; чекаємо паузу в наборі, щоб не слати запит на кожну літеру.
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const q = query.trim();
      api<AdminUser[]>(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`)
        .then((list) => {
          if (!active) return;
          setRows(list);
          setFailed(false);
        })
        .catch((e: unknown) => {
          noteAuthError(e);
          if (active) setFailed(true);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, reload]);

  if (failed)
    return (
      <div
        role="alert"
        className="mb-4 px-4 py-2.5 flex flex-wrap items-center gap-3 rounded-control border border-danger/40 bg-danger-soft text-[13px] text-danger"
      >
        Не вдалося завантажити користувачів
        <Button onClick={() => setReload((n) => n + 1)}>Спробувати ще раз</Button>
      </div>
    );
  if (!rows)
    return (
      <p role="status" className="py-10 text-center text-[14px] text-ink-2">
        Завантаження…
      </p>
    );
  const shown = rows.filter((u) => matchesFilter(u, filter));

  return (
    <>
      {shown.length === 0 ? (
        <p className="py-10 text-center text-[14px] text-ink-2">Нічого не знайдено.</p>
      ) : (
        <div className="overflow-x-auto rounded-panel border border-line">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="bg-canvas text-[12px] text-ink-2">
              <tr>
                {["Користувач", "Роль", "Проєкти", "Зареєстровано", "Стан"].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
                <th className="px-4 py-2.5 text-right font-medium">Дії</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((u) => {
                const self = u.id === me?.id;
                return (
                  <tr key={u.id} className="border-t border-line hover:bg-canvas/60">
                    <td className="px-4 py-2.5">
                      <p className="font-medium break-all">{u.name}</p>
                      <p className="text-[12px] text-ink-2 break-all">{u.email}</p>
                    </td>
                    <td className="px-4 py-2.5 text-ink-2">
                      {u.role === "admin" ? "Адміністратор" : "Користувач"}
                    </td>
                    <td className="px-4 py-2.5 text-ink-2 tabular-nums">{u.projects}</td>
                    <td className="px-4 py-2.5 text-ink-2 tabular-nums">{date(u.created_at)}</td>
                    <td className="px-4 py-2.5">
                      {u.blocked ? (
                        <span className="px-2 py-0.5 rounded-full bg-danger-soft text-danger text-[12px] font-medium">
                          Заблоковано
                        </span>
                      ) : (
                        <span className="text-ink-2">Активний</span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {self ? (
                        <p className="text-right text-[12px] text-ink-2">Це ви</p>
                      ) : (
                        <div className="flex justify-end gap-1">
                          <IconButton
                            label={`${u.role === "admin" ? "Забрати права адміністратора" : "Зробити адміністратором"}: ${u.name}`}
                            onClick={() => setConfirm({ user: u, action: "role" })}
                          >
                            {u.role === "admin" ? <ShieldOff size={16} /> : <ShieldCheck size={16} />}
                          </IconButton>
                          <IconButton
                            label={`${u.blocked ? "Розблокувати" : "Заблокувати"}: ${u.name}`}
                            onClick={() => setConfirm({ user: u, action: "block" })}
                          >
                            {u.blocked ? <LockOpen size={16} /> : <Lock size={16} />}
                          </IconButton>
                          <IconButton
                            label={`Видалити: ${u.name}`}
                            onClick={() => setConfirm({ user: u, action: "delete" })}
                          >
                            <Trash2 size={16} />
                          </IconButton>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {rows.length >= 200 && (
        <p className="mt-3 text-[12px] text-ink-2">
          Показано перші 200. Уточніть пошук, щоб знайти інших.
        </p>
      )}
      {confirm && (
        <ConfirmDialog
          {...confirm}
          onClose={() => setConfirm(null)}
          onDone={() => {
            setConfirm(null);
            setReload((n) => n + 1);
          }}
        />
      )}
    </>
  );
}

function ConfirmDialog({
  user,
  action,
  onClose,
  onDone,
}: {
  user: AdminUser;
  action: Action;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { title, text, button } = describeAction(user, action);
  const path = `/admin/users/${encodeURIComponent(user.id)}`;
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      if (action === "delete") await api(path, "DELETE");
      else
        await api(
          path,
          "PATCH",
          action === "role"
            ? { role: user.role === "admin" ? "user" : "admin" }
            : { blocked: !user.blocked },
        );
      onDone();
    } catch (e) {
      noteAuthError(e);
      setError(e instanceof ApiError ? e.message : "Сталася помилка");
      setBusy(false);
    }
  };
  const danger = action === "delete" || (action === "block" && !user.blocked);
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-[14px] break-words">{text}</p>
      {error && (
        <p role="alert" className="mt-3 text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Скасувати</Button>
        <Button
          variant={danger ? "danger" : "primary"}
          disabled={busy}
          onClick={() => void run()}
        >
          {button}
        </Button>
      </div>
    </Modal>
  );
}
