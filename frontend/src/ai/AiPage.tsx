import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  CircleAlert,
  CircleCheck,
  ClipboardCheck,
  LoaderCircle,
  Pencil,
  Plus,
  Send,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { ApiError, api } from "../api/client";
import type { ProjectDto } from "../api/projectData";
import type { SavedScene } from "../api/projectData";
import { num, num2, uah } from "../editor/format";
import { buildEstimate } from "../estimate/estimateList";
import AppShell from "../projects/AppShell";
import { toCard } from "../projects/projectList";
import type { ProjectCard } from "../projects/projectList";
import { useCreateProject } from "../projects/useCreateProject";
import { noteAuthError } from "../store/auth";
import { loadCatalog } from "../store/catalog";
import { Button, IconButton, Panel } from "../ui";
import { checkProject, summarize } from "./checkup";
import type { Finding } from "./checkup";
import { IDEAS, PROMPT_MAX, useAdvice, useAiStatus } from "./useAdvice";

async function load() {
  const [dtos] = await Promise.all([
    api<ProjectDto[]>("/projects"),
    loadCatalog(),
  ]);
  return dtos.map(toCard).sort((a, b) => b.updatedAt - a.updatedAt);
}

export default function AiPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [cards, setCards] = useState<ProjectCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const configured = useAiStatus();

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
  }, [attempt]);

  const { busy, create } = useCreateProject(showError);
  // Без номера в адресі — проєкт, який змінювали останнім.
  const card = id ? cards?.find((c) => c.id === id) : cards?.[0];

  return (
    <AppShell
      active="ai"
      isFirst={cards?.length === 0}
      creating={busy}
      onCreate={create}
      onError={showError}
      search={
        !!cards?.length && (
          <select
            aria-label="Проєкт"
            value={card?.id ?? ""}
            onChange={(e) =>
              navigate(`/ai/${encodeURIComponent(e.target.value)}`)
            }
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
      <h1 className="text-[26px] lg:text-[30px] font-bold leading-tight">
        AI-помічник
      </h1>
      <p className="mt-1.5 text-[14px] text-ink-2">
        Поради щодо інтер'єру для вашого проєкту та перевірка, що варто
        виправити.
      </p>

      {configured === false && (
        <div
          role="status"
          className="mt-4 px-4 py-3 flex gap-3 rounded-control border border-accent-line bg-accent-soft text-[13px] leading-relaxed"
        >
          <Sparkles size={18} className="shrink-0 mt-0.5 text-accent" />
          <p>
            <b className="font-semibold">AI ще не підключено.</b> Поки що
            працює перевірка проєкту — їй AI не потрібен. Запитання можна буде
            ставити, коли на сервер додадуть ключ Gemini.
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 px-4 py-2.5 flex flex-wrap items-center gap-3 rounded-control border border-danger/40 bg-danger-soft text-[13px] text-danger"
        >
          {error}
          {!cards && (
            <Button
              onClick={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
            >
              Спробувати ще раз
            </Button>
          )}
        </div>
      )}

      {!cards && !error && (
        <p role="status" className="mt-6 flex items-center gap-3 text-[14px] text-ink-2">
          <LoaderCircle size={20} className="animate-spin text-accent motion-reduce:animate-none" />
          Завантаження…
        </p>
      )}

      {cards?.length === 0 && (
        <section className="mt-6 py-12 px-4 rounded-panel border border-line bg-canvas text-center">
          <Sparkles size={40} strokeWidth={1.6} className="mx-auto mb-3 text-accent" />
          <h2 className="text-[17px] font-semibold">Порадитися поки нема про що</h2>
          <p className="mt-1 mb-4 text-[13px] text-ink-2">
            Створіть проєкт, і помічник підкаже, як його покращити.
          </p>
          <Button variant="brand" disabled={busy} onClick={create} className="h-11 px-8">
            <Plus size={18} /> Новий проєкт
          </Button>
        </section>
      )}

      {!!cards?.length && !card && (
        <p role="alert" className="mt-6 text-[14px]">
          Проєкт не знайдено. Виберіть інший зі списку вгорі.
        </p>
      )}

      {card && !card.scene && (
        <p role="alert" className="mt-6 text-[14px] text-danger">
          Дані проєкту «{card.name}» пошкоджено, тому перевірити його не вдалося.
        </p>
      )}

      {card?.scene && (
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
          <Chat key={card.id} card={card} configured={configured} />
          <Side card={card} scene={card.scene} />
        </div>
      )}
    </AppShell>
  );
}

function Chat({
  card,
  configured,
}: {
  card: ProjectCard;
  configured: boolean | null;
}) {
  const on = configured === true;
  const { items, pending, error, ask } = useAdvice(card.id, configured !== false);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [items, pending, error]);

  const send = async (prompt: string) => {
    setText("");
    if (!(await ask(prompt))) setText(prompt);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(text.trim());
  };

  return (
    <section
      aria-label="Розмова з AI-помічником"
      className="h-[min(620px,calc(100dvh-220px))] min-h-[420px] flex flex-col rounded-panel border border-line bg-surface"
    >
      <header className="h-12 shrink-0 px-4 flex items-center gap-2.5 border-b border-line">
        <Sparkles size={18} className="text-accent" />
        <h2 className="flex-1 text-[15px] font-semibold truncate">
          Розмова про «{card.name}»
        </h2>
      </header>

      <div
        role="log"
        aria-label="Розмова з порадником"
        className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-[14px] leading-relaxed"
      >
        <p className="text-ink-2">
          Помічник бачить розміри кімнат, меблі, двері, вікна й матеріали
          збереженого проєкту. AI може помилятися, тож перевіряйте поради.
        </p>
        {!items.length && pending === null && (
          <div className="flex flex-col items-start gap-2">
            {IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                disabled={!on}
                onClick={() => void send(idea)}
                className="px-3 py-1.5 rounded-control border border-line text-left text-[13px] enabled:hover:border-accent-line enabled:hover:bg-accent-soft disabled:text-ink-3 disabled:cursor-not-allowed"
              >
                {idea}
              </button>
            ))}
          </div>
        )}
        {items.map((a) => (
          <div key={a.id} className="space-y-2">
            <Bubble>{a.prompt}</Bubble>
            <p className="mr-10 px-3.5 py-2.5 rounded-xl bg-canvas whitespace-pre-wrap break-words">
              {a.response.replaceAll("**", "")}
            </p>
          </div>
        ))}
        {pending !== null && (
          <div className="space-y-2">
            <Bubble>{pending}</Bubble>
            <p role="status" className="text-ink-2">
              Помічник думає…
            </p>
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="px-3 py-2 rounded-control border border-danger/40 bg-danger-soft text-[13px] text-danger"
          >
            {error}
          </p>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="p-3 border-t border-line flex gap-2">
        <input
          disabled={!on}
          aria-label="Запит до AI"
          placeholder={on ? "Напишіть запитання…" : "AI ще не підключено"}
          maxLength={PROMPT_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 min-w-0 h-10 px-3 rounded-control border border-line bg-surface text-[14px] placeholder:text-ink-3 focus:border-accent outline-none disabled:bg-canvas"
        />
        <IconButton
          type="submit"
          label="Надіслати"
          disabled={!on || pending !== null || !text.trim()}
        >
          <Send size={17} />
        </IconButton>
      </form>
    </section>
  );
}

function Bubble({ children }: { children: string }) {
  return (
    <p className="ml-10 px-3.5 py-2.5 rounded-xl bg-accent-soft whitespace-pre-wrap break-words">
      {children}
    </p>
  );
}

const ICON = {
  error: <CircleAlert size={16} className="text-danger" />,
  warning: <TriangleAlert size={16} className="text-warn" />,
  ok: <CircleCheck size={16} className="text-accent" />,
} satisfies Record<Finding["severity"], unknown>;

function Side({ card, scene }: { card: ProjectCard; scene: SavedScene }) {
  const { findings, summary, total } = useMemo(() => {
    const e = buildEstimate(scene);
    return {
      findings: checkProject(scene, e),
      summary: summarize(scene, e),
      total: e.hasUnknownCost || e.hasMissing ? null : e.total,
    };
  }, [scene]);
  const rows: [string, string][] = [
    ["Кімнат", num(summary.rooms)],
    ["Площа підлоги", `${num2(summary.area)} м²`],
    ["Меблів і декору", num(summary.objects)],
    ["Дверей / вікон", `${num(summary.doors)} / ${num(summary.windows)}`],
    ["Вибрано матеріалів", `${num(summary.chosen)} з ${num(summary.surfaces)}`],
    ["Вартість матеріалів", total === null ? "неповна" : uah(total)],
  ];

  return (
    <div className="space-y-5">
      <Panel title="Перевірка проєкту" icon={<ClipboardCheck size={18} />}>
        <ul className="space-y-2 text-[13px] leading-snug">
          {findings.map((f, i) => (
            <li key={i} className="flex gap-2">
              <span className="shrink-0 mt-px">{ICON[f.severity]}</span>
              {f.text}
            </li>
          ))}
        </ul>
        <Link
          to={`/projects/${encodeURIComponent(card.id)}`}
          className="mt-4 h-10 flex items-center justify-center gap-2 rounded-control border border-line text-[14px] font-medium hover:bg-canvas"
        >
          <Pencil size={16} /> Виправити в редакторі
        </Link>
      </Panel>
      <Panel title="Що бачить помічник" icon={<Sparkles size={18} />}>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-2">{k}</dt>
              <dd className="text-right font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}
