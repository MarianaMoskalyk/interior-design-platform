import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Folder,
  LayoutGrid,
  LoaderCircle,
  Plus,
  Rows3,
  Search,
} from "lucide-react";
import { ApiError, api } from "../api/client";
import { parseProject } from "../api/projectData";
import type { ProjectDto, ProjectInput } from "../api/projectData";
import { noteAuthError } from "../store/auth";
import { loadCatalog } from "../store/catalog";
import { Button, IconButton, Modal } from "../ui";
import ShareDialog from "../share/ShareDialog";
import AppShell from "./AppShell";
import ProjectTile from "./ProjectTile";
import RoomImage from "./RoomImage";
import { RECENT_DAYS, SORTS, selectCards, toCard } from "./projectList";
import type { ProjectCard, SortKey } from "./projectList";
import { TEMPLATES } from "./templates";
import { variantName } from "../compare/compare";

const VIEW_KEY = "roomplan.projects.view";
const path = (id: string) => `/projects/${encodeURIComponent(id)}`;

function savedView() {
  try {
    return localStorage.getItem(VIEW_KEY) === "list";
  } catch {
    return false;
  }
}

type Dialog = { kind: "rename" | "delete" | "share"; card: ProjectCard };

export default function ProjectsPage() {
  const navigate = useNavigate();
  const [cards, setCards] = useState<ProjectCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState(false);
  const [sort, setSort] = useState<SortKey>("date");
  const [list, setList] = useState(savedView);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const touch = useCallback(() => setNow(Date.now()), []);

  const showError = useCallback((e: unknown) => {
    noteAuthError(e);
    setError(e instanceof ApiError ? e.message : "Сталася помилка");
  }, []);

  const load = useCallback(async () => {
    // Каталог потрібен для вартості й текстур; без нього є вбудований.
    const [dtos] = await Promise.all([
      api<ProjectDto[]>("/projects"),
      loadCatalog(),
    ]);
    return dtos.map(toCard);
  }, []);

  useEffect(() => {
    let active = true;
    load().then(
      (next) => {
        if (!active) return;
        setCards(next);
        touch();
      },
      (e: unknown) => {
        if (!active) return;
        setFailed(true);
        showError(e);
      },
    );
    return () => {
      active = false;
    };
  }, [load, showError, touch]);

  const retry = async () => {
    setFailed(false);
    setError(null);
    try {
      setCards(await load());
      touch();
    } catch (e) {
      setFailed(true);
      showError(e);
    }
  };

  const shown = useMemo(
    () => (cards ? selectCards(cards, query, recent, sort, now) : []),
    [cards, query, recent, sort, now],
  );
  // Зображення шаблонів малюємо після завантаження каталогу.
  const ready = cards !== null;
  const previews = useMemo(
    () => (ready ? TEMPLATES.map((t) => parseProject(t.build())) : []),
    [ready],
  );

  const create = async (input: ProjectInput) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { id } = await api<ProjectDto>("/projects", "POST", input);
      navigate(path(id));
    } catch (e) {
      showError(e);
      setBusy(false);
    }
  };
  const createEmpty = () => void create(TEMPLATES[0].build());

  const duplicate = async (card: ProjectCard) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const dto = await api<ProjectDto>(`${path(card.id)}/duplicate`, "POST");
      setCards((all) => all && [toCard(dto), ...all]);
      touch();
    } catch (e) {
      showError(e);
    }
    setBusy(false);
  };

  // Варіант — копія з назвою «… (варіант B)», щоб порівняти два рішення.
  const variant = async (card: ProjectCard) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const copy = await api<ProjectDto>(`${path(card.id)}/duplicate`, "POST");
      const name = variantName(card.name, (cards ?? []).map((c) => c.name));
      const dto = await api<ProjectDto>(path(copy.id), "PATCH", { name });
      setCards((all) => all && [toCard(dto), ...all]);
      touch();
    } catch (e) {
      showError(e);
    }
    setBusy(false);
  };

  const rename = async (card: ProjectCard, name: string) => {
    const dto = await api<ProjectDto>(path(card.id), "PATCH", { name });
    setCards((all) => all && all.map((c) => (c.id === card.id ? toCard(dto) : c)));
    touch();
  };

  const remove = async (card: ProjectCard) => {
    await api(path(card.id), "DELETE");
    setCards((all) => all && all.filter((c) => c.id !== card.id));
  };

  const setView = (next: boolean) => {
    setList(next);
    try {
      localStorage.setItem(VIEW_KEY, next ? "list" : "grid");
    } catch {
      // Вигляд просто не запам'ятається.
    }
  };

  const chip = (active: boolean) =>
    `h-10 px-5 rounded-control text-[14px] font-medium transition-colors ${
      active
        ? "bg-accent text-white"
        : "bg-canvas text-ink-2 hover:text-ink"
    }`;

  return (
    <AppShell
      active="projects"
      isFirst={cards?.length === 0}
      creating={busy}
      onCreate={createEmpty}
      onError={showError}
      search={
        <label className="h-11 px-3.5 flex items-center gap-2.5 rounded-control border border-line bg-canvas focus-within:border-accent">
          <Search size={18} className="shrink-0 text-ink-3" />
          <input
            type="search"
            aria-label="Пошук за назвою проєкту"
            placeholder="Пошук за назвою проєкту…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 min-w-0 bg-transparent text-[14px] outline-none placeholder:text-ink-3"
          />
        </label>
      }
    >
      <h1 className="text-[26px] lg:text-[30px] font-bold leading-tight">
        Мої проєкти
      </h1>
      <p className="mt-1.5 text-[14px] text-ink-2">
        Тут зберігаються всі ваші проєкти. Створюйте, редагуйте та продовжуйте
        роботу в будь-який час.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 px-4 py-2.5 flex flex-wrap items-center gap-3 rounded-control border border-danger/40 bg-danger-soft text-[13px] text-danger"
        >
          {error}
          {failed && (
            <Button onClick={() => void retry()}>Спробувати ще раз</Button>
          )}
        </div>
      )}

      {cards === null && !failed && (
        <div
          role="status"
          className="mt-6 py-16 rounded-panel border border-line bg-canvas text-center"
        >
          <LoaderCircle
            size={36}
            className="mx-auto mb-4 animate-spin text-accent motion-reduce:animate-none"
          />
          <p className="text-[16px] font-semibold">Завантаження проєктів…</p>
          <p className="mt-1 text-[13px] text-ink-2">Зачекайте, будь ласка</p>
        </div>
      )}

      {cards?.length === 0 && (
        <section className="mt-6 py-12 px-4 rounded-panel border border-line bg-canvas text-center">
          <Folder size={40} strokeWidth={1.6} className="mx-auto mb-3 text-accent" />
          <h2 className="text-[17px] font-semibold">У вас ще немає проєктів</h2>
          <p className="mt-1 mb-4 text-[13px] text-ink-2">
            Створіть свій перший проєкт, щоб почати планувати ремонт у 3D.
          </p>
          <Button
            variant="brand"
            disabled={busy}
            onClick={createEmpty}
            className="h-11 px-8"
          >
            <Plus size={18} /> Новий проєкт
          </Button>
        </section>
      )}

      {!!cards?.length && (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Які проєкти показати" className="flex gap-2">
              <button
                type="button"
                aria-pressed={!recent}
                onClick={() => setRecent(false)}
                className={chip(!recent)}
              >
                Усі
              </button>
              <button
                type="button"
                aria-pressed={recent}
                title={`Змінені за останні ${RECENT_DAYS} днів`}
                onClick={() => setRecent(true)}
                className={chip(recent)}
              >
                Нещодавні
              </button>
            </div>
            <label className="sm:ml-auto flex items-center gap-2.5 text-[13px] text-ink-2">
              Сортувати:
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="h-10 px-3 rounded-control border border-line bg-surface text-[13px] text-ink"
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <div role="group" aria-label="Вигляд" className="hidden sm:flex gap-1">
              <IconButton label="Плитка" active={!list} onClick={() => setView(false)}>
                <LayoutGrid size={18} />
              </IconButton>
              <IconButton label="Список" active={list} onClick={() => setView(true)}>
                <Rows3 size={18} />
              </IconButton>
            </div>
          </div>

          <h2 className="mt-6 mb-3 text-[17px] font-semibold">Ваші проєкти</h2>
          {shown.length ? (
            <ul
              className={`grid gap-4 ${
                list
                  ? ""
                  : "sm:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]"
              }`}
            >
              {shown.map((card) => (
                <ProjectTile
                  key={card.id}
                  card={card}
                  list={list}
                  onOpen={() => navigate(path(card.id))}
                  onEstimate={() => navigate(`/estimate/${encodeURIComponent(card.id)}`)}
                  onDuplicate={() => void duplicate(card)}
                  onVariant={() => void variant(card)}
                  onCompare={() => navigate(`/compare/${encodeURIComponent(card.id)}`)}
                  onShare={() => setDialog({ kind: "share", card })}
                  onRename={() => setDialog({ kind: "rename", card })}
                  onDelete={() => setDialog({ kind: "delete", card })}
                />
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-[14px] text-ink-2">
              {query.trim()
                ? "Нічого не знайдено. Змініть запит."
                : `За останні ${RECENT_DAYS} днів змін не було.`}
            </p>
          )}
        </>
      )}

      {ready && (
        <section className="mt-8">
          <h2 className="text-[17px] font-semibold">Почати з шаблону</h2>
          <p className="mt-1 mb-3 text-[13px] text-ink-2">
            Використовуйте готові шаблони, щоб швидше створити свій проєкт.
          </p>
          <div className="-mx-4 px-4 pb-2 flex gap-3 overflow-x-auto sm:mx-0 sm:px-0 sm:grid sm:gap-4 sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
            {TEMPLATES.map((t, i) => (
              <button
                key={t.id}
                type="button"
                disabled={busy}
                onClick={() => void create(t.build())}
                className="w-44 shrink-0 sm:w-auto p-3 rounded-panel border border-line bg-canvas text-left transition-colors enabled:hover:border-accent disabled:opacity-60"
              >
                <RoomImage
                  cacheKey={`template:${t.id}`}
                  scene={previews[i]}
                  className="mb-2 w-full aspect-[3/2]"
                />
                <span className="flex items-center gap-2">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-semibold">
                      {t.title}
                    </span>
                    <span className="block mt-0.5 text-[12px] text-ink-2">
                      {t.text}
                    </span>
                  </span>
                  <span className="size-8 shrink-0 grid place-items-center rounded-full border border-accent-line bg-surface text-accent">
                    <ArrowRight size={16} />
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {dialog?.kind === "rename" && (
        <RenameDialog
          card={dialog.card}
          onClose={() => setDialog(null)}
          onSave={(name) => rename(dialog.card, name)}
        />
      )}
      {dialog?.kind === "share" && (
        <ShareDialog
          projectId={dialog.card.id}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteDialog
          card={dialog.card}
          onClose={() => setDialog(null)}
          onDelete={() => remove(dialog.card)}
        />
      )}
    </AppShell>
  );
}

/** Виконує дію й показує помилку прямо у вікні. */
function useDialogAction(action: () => Promise<void>, onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      onClose();
    } catch (e) {
      noteAuthError(e);
      setError(e instanceof ApiError ? e.message : "Сталася помилка");
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function DialogError({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="mt-3 text-[13px] text-danger">
      {text}
    </p>
  ) : null;
}

function RenameDialog({
  card,
  onClose,
  onSave,
}: {
  card: ProjectCard;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(card.name);
  const { busy, error, run } = useDialogAction(
    () => onSave(name.trim()),
    onClose,
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() === card.name) onClose();
    else if (name.trim()) void run();
  };
  return (
    <Modal title="Перейменувати проєкт" onClose={onClose}>
      <form onSubmit={submit}>
        <input
          autoFocus
          aria-label="Назва проєкту"
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.target.select()}
          className="w-full h-11 px-3 rounded-control border border-line text-[14px] outline-none focus:border-accent"
        />
        <DialogError text={error} />
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={onClose}>Скасувати</Button>
          <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
            Зберегти
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteDialog({
  card,
  onClose,
  onDelete,
}: {
  card: ProjectCard;
  onClose: () => void;
  onDelete: () => Promise<void>;
}) {
  const { busy, error, run } = useDialogAction(onDelete, onClose);
  return (
    <Modal title="Видалити проєкт?" onClose={onClose}>
      <p className="text-[14px] break-words">
        «{card.name}» буде видалено назавжди. Повернути його не вийде.
      </p>
      <DialogError text={error} />
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Скасувати</Button>
        <Button variant="danger" disabled={busy} onClick={() => void run()}>
          Видалити
        </Button>
      </div>
    </Modal>
  );
}
