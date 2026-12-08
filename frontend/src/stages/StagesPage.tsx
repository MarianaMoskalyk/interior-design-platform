import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Check, ListChecks, LoaderCircle, Minus, Pencil, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { ApiError, api } from "../api/client";
import type { ProjectDto, SavedScene } from "../api/projectData";
import AppShell from "../projects/AppShell";
import { toCard } from "../projects/projectList";
import type { ProjectCard } from "../projects/projectList";
import { useCreateProject } from "../projects/useCreateProject";
import { noteAuthError } from "../store/auth";
import { loadCatalog } from "../store/catalog";
import { Button, IconButton, Segmented } from "../ui";
import { LIMITS, moveStage, newStage, rescale, schedule, stagesOf, workOf } from "./stages";
import type { Stage, StageId, StageProgress, Weekend } from "./stages";

async function load() {
  const [dtos] = await Promise.all([api<ProjectDto[]>("/projects"), loadCatalog()]);
  return dtos.map(toCard).sort((a, b) => b.updatedAt - a.updatedAt);
}

const SAVE_DELAY = 500;
const dateText = (t: number) =>
  new Date(t).toLocaleDateString("uk-UA", { day: "numeric", month: "short", timeZone: "UTC" });
const weekday = (t: number) =>
  new Date(t).toLocaleDateString("uk-UA", { weekday: "short", timeZone: "UTC" });

/** «1 день», «3 дні», «5 днів». */
function daysText(n: number) {
  const ten = n % 10;
  const hundred = n % 100;
  const word =
    ten === 1 && hundred !== 11
      ? "день"
      : ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)
        ? "дні"
        : "днів";
  return `${n} ${word}`;
}

/** Етапи ремонту: порядок робіт, тривалість, дати й позначки «готово». */
export default function StagesPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [cards, setCards] = useState<ProjectCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showError = (e: unknown) => {
    noteAuthError(e);
    setError(e instanceof ApiError ? e.message : "Сталася помилка");
  };

  useEffect(() => {
    let active = true;
    load().then(
      (next) => active && setCards(next),
      (e: unknown) => active && showError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  const { busy, create } = useCreateProject(showError);
  const card = id ? cards?.find((c) => c.id === id) : cards?.[0];

  return (
    <AppShell
      active="stages"
      isFirst={cards?.length === 0}
      creating={busy}
      onCreate={create}
      onError={showError}
      search={
        !!cards?.length && (
          <select
            aria-label="Проєкт"
            value={card?.id ?? ""}
            onChange={(e) => navigate(`/stages/${encodeURIComponent(e.target.value)}`)}
            className="w-full h-11 px-3 rounded-control border border-line bg-canvas text-[14px]"
          >
            {!card && <option value="">Виберіть проєкт</option>}
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )
      }
    >
      <h1 className="text-[26px] lg:text-[30px] font-bold leading-tight">Етапи ремонту</h1>
      {error && (
        <p role="alert" className="mt-4 text-[14px] text-danger">
          {error}
        </p>
      )}
      {!cards && !error && (
        <p role="status" className="mt-6 flex items-center gap-3 text-[14px] text-ink-2">
          <LoaderCircle size={20} className="animate-spin text-accent motion-reduce:animate-none" />
          Завантаження…
        </p>
      )}
      {cards?.length === 0 && (
        <section className="mt-6 py-12 px-4 rounded-panel border border-line bg-canvas text-center">
          <ListChecks size={40} strokeWidth={1.6} className="mx-auto mb-3 text-accent" />
          <h2 className="text-[17px] font-semibold">Планувати поки нічого</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            Створіть проєкт, і тут з'явиться план робіт.
          </p>
        </section>
      )}
      {!!cards?.length && !card && (
        <p role="alert" className="mt-6 text-[14px]">
          Проєкт не знайдено. Виберіть інший зі списку вгорі.
        </p>
      )}
      {card && !card.scene && (
        <p role="alert" className="mt-6 text-[14px] text-danger">
          Дані проєкту «{card.name}» пошкоджено, тому скласти план не вдалося.
        </p>
      )}
      {card?.scene && <Plan key={card.id} card={card} scene={card.scene} />}
    </AppShell>
  );
}

const WEEKENDS: { value: Weekend; label: string }[] = [
  { value: "sun", label: "Вихідний — неділя" },
  { value: "sat-sun", label: "Субота й неділя" },
];

function Plan({ card, scene }: { card: ProjectCard; scene: SavedScene }) {
  const [progress, setProgress] = useState<StageProgress>(card.stages);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [editing, setEditing] = useState<StageId | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const stages = useMemo(() => stagesOf(scene, progress), [scene, progress]);
  const plan = schedule(stages, progress);

  const change = (next: StageProgress) => {
    // Етапи, яких уже немає, не зберігаємо.
    const known = new Set(stagesOf(scene, next).map((s) => s.id));
    const clean = { ...next, done: next.done.filter((d) => known.has(d)) };
    setProgress(clean);
    setStatus("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api(`/projects/${encodeURIComponent(card.id)}/stages`, "PUT", clean).then(
        () => setStatus("saved"),
        (e: unknown) => {
          noteAuthError(e);
          setStatus("error");
        },
      );
    }, SAVE_DELAY);
  };
  // Перша зміна копіює шаблон у власний список.
  const setList = (list: Stage[]) => change({ ...progress, list });
  const update = (id: StageId, patch: Partial<Stage>) =>
    setList(
      stages.map((s) => {
        if (s.id !== id) return s;
        const next = { ...s, ...patch };
        if (next.days === s.days) return next;
        // Нові дні: висихання не довше за етап, обсяг роботи — з днів для цієї бригади.
        const wait = Math.min(s.wait ?? 0, next.days - 1);
        const { wait: _wait, ...rest } = next;
        return { ...rest, ...(wait > 0 && { wait }), work: workOf(next.days, wait, progress.crew) };
      }),
    );
  // Своїм етапам перераховуємо дні, шаблон складеться заново сам.
  const setCrew = (crew: number) =>
    change({
      ...progress,
      crew,
      list: progress.list && rescale(progress.list, progress.crew, crew),
    });
  const remove = (s: Stage) => {
    if (!window.confirm(`Прибрати етап «${s.title}»?`)) return;
    setList(stages.filter((x) => x.id !== s.id));
  };
  const add = () => {
    const stage = newStage(stages);
    setList([...stages, stage]);
    setEditing(stage.id);
  };
  const reset = () => {
    if (!window.confirm("Повернути етапи з проєкту? Ваші зміни в етапах пропадуть.")) return;
    setEditing(null);
    change({ ...progress, list: null });
  };
  const toggle = (id: StageId, on: boolean) =>
    change({
      ...progress,
      done: on ? [...progress.done, id] : progress.done.filter((d) => d !== id),
    });
  const share = plan.total ? plan.finished / plan.total : 0;

  return (
    <>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="mr-auto text-[14px] text-ink-2">
          <span className="font-semibold text-ink">{card.name}</span>: {stages.length} етапів,
          приблизно {daysText(plan.total)} роботи
        </p>
        <div className="print:hidden flex flex-wrap gap-2">
          <Link
            to={`/projects/${encodeURIComponent(card.id)}`}
            className="h-9 px-3 inline-flex items-center gap-2 rounded-control border border-line text-[13px] font-medium hover:border-accent-line hover:bg-accent-soft"
          >
            <Pencil size={16} /> Відкрити в редакторі
          </Link>
          <Button onClick={() => window.print()}>
            <Printer size={16} /> Друк або PDF
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,260px)_1fr] items-start">
        <div className="space-y-2">
          <label className="block">
            <span className="block mb-1 text-[12px] text-ink-2">Початок ремонту</span>
            <input
              type="date"
              value={progress.start ?? ""}
              onChange={(e) => change({ ...progress, start: e.target.value || null })}
              className="w-full h-9 px-2.5 rounded-control border border-line bg-surface text-[13px]"
            />
          </label>
          <Segmented
            label="Вихідні дні"
            value={progress.weekend}
            options={WEEKENDS}
            onChange={(weekend) => change({ ...progress, weekend })}
            className="print:hidden"
          />
          <div className="flex items-center gap-2">
            <span className="mr-auto text-[13px]">Майстрів у бригаді</span>
            <IconButton
              label="Менше майстрів"
              disabled={progress.crew <= 1}
              onClick={() => setCrew(progress.crew - 1)}
              className="print:hidden size-8"
            >
              <Minus size={14} />
            </IconButton>
            <b className="min-w-6 text-center tabular-nums text-[14px]" aria-live="polite">
              {progress.crew}
            </b>
            <IconButton
              label="Більше майстрів"
              disabled={progress.crew >= LIMITS.crew}
              onClick={() => setCrew(progress.crew + 1)}
              className="print:hidden size-8"
            >
              <Plus size={14} />
            </IconButton>
          </div>
        </div>
        <div className="p-3 rounded-panel border border-line bg-canvas text-[13px]">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <span>
              Виконано: <b>{Math.round(share * 100)}&nbsp;%</b> ({daysText(plan.finished)} з{" "}
              {plan.total})
            </span>
            {plan.end !== null && (
              <span>
                Завершення: <b>{dateText(plan.end)}</b>
              </span>
            )}
            <span role="status" className="ml-auto print:hidden flex items-center gap-1.5 text-[12px] text-ink-2">
              {status === "saving" && "Зберігаємо…"}
              {status === "saved" && (
                <>
                  <Check size={14} className="text-success" /> Збережено
                </>
              )}
              {status === "error" && <span className="text-danger">Не вдалося зберегти</span>}
            </span>
          </div>
          <div
            className="mt-2 h-2 rounded-full bg-line overflow-hidden"
            role="progressbar"
            aria-label="Виконано робіт"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(share * 100)}
          >
            <div className="h-full bg-success" style={{ width: `${share * 100}%` }} />
          </div>
          {plan.end === null && (
            <p className="mt-2 text-ink-2">Вкажіть дату початку, щоб побачити дати етапів.</p>
          )}
        </div>
      </div>

      {progress.list && (
        <div className="print:hidden mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-ink-2">
          <span className="mr-auto">
            Етапи змінено вручну, тож зміни в проєкті їх не оновлюють.
          </span>
          <Button onClick={reset}>
            <RotateCcw size={16} /> Повернути етапи з проєкту
          </Button>
        </div>
      )}

      <ol className="mt-4 space-y-3">
        {plan.rows.map((s, i) => (
          <li
            key={s.id}
            className={`p-4 rounded-panel border break-inside-avoid ${s.done ? "border-line bg-canvas" : "border-line bg-surface"}`}
          >
            {editing === s.id ? (
              <StageForm
                stage={s}
                number={i + 1}
                onSave={(patch) => {
                  update(s.id, patch);
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                <label className="mr-auto flex items-start gap-3 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={s.done}
                    onChange={(e) => toggle(s.id, e.target.checked)}
                    className="mt-1 size-4 accent-accent"
                  />
                  <span className="min-w-0">
                    <span className={`text-[15px] font-semibold break-words ${s.done ? "line-through text-ink-2" : ""}`}>
                      {i + 1}. {s.title}
                    </span>
                    {!!s.works.length && (
                      <ul className="mt-1 text-[13px] text-ink-2 list-disc pl-4">
                        {s.works.map((w, k) => (
                          <li key={k} className="break-words">{w}</li>
                        ))}
                      </ul>
                    )}
                  </span>
                </label>
                <div className="flex items-start gap-2">
                  <div className="text-right text-[13px] tabular-nums whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      <IconButton
                        label={`Менше днів: ${s.title}`}
                        disabled={s.days <= 1}
                        onClick={() => update(s.id, { days: s.days - 1 })}
                        className="print:hidden size-7"
                      >
                        <Minus size={14} />
                      </IconButton>
                      <b className="min-w-[56px] text-center">{daysText(s.days)}</b>
                      <IconButton
                        label={`Більше днів: ${s.title}`}
                        disabled={s.days >= LIMITS.days}
                        onClick={() => update(s.id, { days: s.days + 1 })}
                        className="print:hidden size-7"
                      >
                        <Plus size={14} />
                      </IconButton>
                    </div>
                    {s.from !== null && s.to !== null && (
                      <span className="block text-ink-2">
                        {s.from === s.to
                          ? `${weekday(s.from)}, ${dateText(s.from)}`
                          : `${dateText(s.from)} – ${dateText(s.to)}`}
                      </span>
                    )}
                  </div>
                  <div className="print:hidden flex flex-col sm:flex-row">
                    <IconButton label={`Вище: ${s.title}`} disabled={i === 0} onClick={() => setList(moveStage(stages, s.id, -1))}>
                      <ArrowUp size={16} />
                    </IconButton>
                    <IconButton
                      label={`Нижче: ${s.title}`}
                      disabled={i === stages.length - 1}
                      onClick={() => setList(moveStage(stages, s.id, 1))}
                    >
                      <ArrowDown size={16} />
                    </IconButton>
                    <IconButton label={`Змінити: ${s.title}`} onClick={() => setEditing(s.id)}>
                      <Pencil size={16} />
                    </IconButton>
                    <IconButton label={`Прибрати: ${s.title}`} onClick={() => remove(s)}>
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="print:hidden mt-3">
        <Button onClick={add} disabled={stages.length >= LIMITS.stages}>
          <Plus size={16} /> Додати етап
        </Button>
      </div>
      <p className="mt-4 text-[13px] text-ink-2">
        Шаблон складено з проєкту за середніми нормами виробітку, з часом на висихання стяжки,
        шпаклівки й фарби: більше майстрів — швидша робота, але висихання не прискорити.
        Змініть етапи під свою бригаду: назву, роботи, кількість днів і порядок.
      </p>
    </>
  );
}

/** Назва, роботи (кожна з нового рядка) і тривалість етапу. */
function StageForm({
  stage,
  number,
  onSave,
  onCancel,
}: {
  stage: Stage;
  number: number;
  onSave: (patch: Partial<Stage>) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(stage.title);
  const [works, setWorks] = useState(stage.works.join("\n"));
  const [days, setDays] = useState(String(stage.days));
  const n = Number(days);
  const daysOk = Number.isInteger(n) && n >= 1 && n <= LIMITS.days;
  const titleOk = !!title.trim();
  const save = () => {
    if (!daysOk || !titleOk) return;
    onSave({
      title: title.trim(),
      works: works
        .split("\n")
        .map((w) => w.trim())
        .filter(Boolean)
        .slice(0, LIMITS.works)
        .map((w) => w.slice(0, LIMITS.work)),
      days: n,
    });
  };
  const input = "w-full px-2.5 rounded-control border border-line bg-surface text-[13px] focus:border-accent outline-none";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
      className="grid gap-3 sm:grid-cols-[1fr_140px]"
      aria-label={`Етап ${number}`}
    >
      <label className="block">
        <span className="block mb-1 text-[12px] text-ink-2">Назва етапу</span>
        <input
          autoFocus
          value={title}
          maxLength={LIMITS.title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={!titleOk}
          className={`${input} h-9 ${titleOk ? "" : "border-danger"}`}
        />
      </label>
      <label className="block">
        <span className="block mb-1 text-[12px] text-ink-2">Робочих днів</span>
        <input
          type="number"
          min={1}
          max={LIMITS.days}
          value={days}
          onChange={(e) => setDays(e.target.value)}
          aria-invalid={!daysOk}
          className={`${input} h-9 tabular-nums ${daysOk ? "" : "border-danger"}`}
        />
      </label>
      <label className="block sm:col-span-2">
        <span className="block mb-1 text-[12px] text-ink-2">Роботи, кожна з нового рядка</span>
        <textarea
          value={works}
          rows={Math.min(8, Math.max(3, works.split("\n").length + 1))}
          onChange={(e) => setWorks(e.target.value)}
          className={`${input} py-2 resize-y`}
        />
      </label>
      <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={!daysOk || !titleOk}>
          <Check size={16} /> Зберегти
        </Button>
        <Button onClick={onCancel}>Скасувати</Button>
        {!titleOk && <span className="text-[12px] text-danger">Вкажіть назву</span>}
        {!daysOk && <span className="text-[12px] text-danger">Днів: від 1 до {LIMITS.days}</span>}
      </div>
    </form>
  );
}
