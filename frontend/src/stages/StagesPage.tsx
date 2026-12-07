import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, ListChecks, LoaderCircle, Pencil, Printer } from "lucide-react";
import { ApiError, api } from "../api/client";
import type { ProjectDto, SavedScene } from "../api/projectData";
import AppShell from "../projects/AppShell";
import { toCard } from "../projects/projectList";
import type { ProjectCard } from "../projects/projectList";
import { useCreateProject } from "../projects/useCreateProject";
import { noteAuthError } from "../store/auth";
import { loadCatalog } from "../store/catalog";
import { Button } from "../ui";
import { buildStages, schedule } from "./stages";
import type { StageId, StageProgress } from "./stages";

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

function Plan({ card, scene }: { card: ProjectCard; scene: SavedScene }) {
  const [progress, setProgress] = useState<StageProgress>(card.stages);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const stages = useMemo(() => buildStages(scene), [scene]);
  const plan = schedule(stages, progress);

  const change = (next: StageProgress) => {
    // Етапи, яких уже немає в проєкті, не зберігаємо.
    const known = new Set(stages.map((s) => s.id));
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

      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,220px)_1fr] items-start">
        <label className="block">
          <span className="block mb-1 text-[12px] text-ink-2">Початок ремонту</span>
          <input
            type="date"
            value={progress.start ?? ""}
            onChange={(e) => change({ ...progress, start: e.target.value || null })}
            className="w-full h-9 px-2.5 rounded-control border border-line bg-surface text-[13px]"
          />
        </label>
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

      <ol className="mt-6 space-y-3">
        {plan.rows.map((s, i) => (
          <li
            key={s.id}
            className={`p-4 rounded-panel border break-inside-avoid ${s.done ? "border-line bg-canvas" : "border-line bg-surface"}`}
          >
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <label className="mr-auto flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.done}
                  onChange={(e) => toggle(s.id, e.target.checked)}
                  className="mt-1 size-4 accent-accent"
                />
                <span>
                  <span className={`text-[15px] font-semibold ${s.done ? "line-through text-ink-2" : ""}`}>
                    {i + 1}. {s.title}
                  </span>
                  <ul className="mt-1 text-[13px] text-ink-2 list-disc pl-4">
                    {s.works.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </span>
              </label>
              <span className="text-right text-[13px] tabular-nums whitespace-nowrap">
                <b>{daysText(s.days)}</b>
                {s.from !== null && s.to !== null && (
                  <span className="block text-ink-2">
                    {s.from === s.to
                      ? `${weekday(s.from)}, ${dateText(s.from)}`
                      : `${dateText(s.from)} – ${dateText(s.to)}`}
                  </span>
                )}
              </span>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[13px] text-ink-2">
        Тривалість орієнтовна, для однієї бригади; неділя — вихідний. Етапи складено з
        проєкту: додайте розетки, сантехніку чи матеріали, і план зміниться.
      </p>
    </>
  );
}
