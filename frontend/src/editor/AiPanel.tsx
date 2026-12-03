import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useParams } from "react-router-dom";
import { Send, Sparkles, X } from "lucide-react";
import { ApiError, api } from "../api/client";
import { saveBeforeLeave, useSync } from "../store/projectSync";
import { IconButton } from "../ui";

interface Advice {
  id: string;
  prompt: string;
  response: string;
}

const AI_TIMEOUT_MS = 40_000; // сервер чекає на AI до 30 с
const PROMPT_MAX = 1000;
const IDEAS = [
  "Як краще розставити меблі?",
  "Які кольори підійдуть для цієї кімнати?",
  "Як зменшити вартість матеріалів?",
];

const problem = (e: unknown) =>
  e instanceof ApiError ? e.message : "Порадник недоступний";

export default function AiPanel({ onClose }: { onClose: () => void }) {
  const { id = "" } = useParams();
  const local = useSync((s) => s.save === "local");
  const [items, setItems] = useState<Advice[]>([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const path = `/projects/${encodeURIComponent(id)}/ai-advice`;

  useEffect(() => {
    if (local) return;
    let active = true;
    api<Advice[]>(path).then(
      (list) => {
        if (!active) return;
        // Відповідь могла прийти раніше за історію.
        setItems((now) => [
          ...list,
          ...now.filter((n) => !list.some((l) => l.id === n.id)),
        ]);
      },
      (e: unknown) => active && setError(problem(e)),
    );
    return () => {
      active = false;
    };
  }, [path, local]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [items, pending, error]);

  const ask = async (prompt: string) => {
    if (!prompt || pending !== null) return;
    setPending(prompt);
    setError(null);
    try {
      // AI бачить збережену кімнату, тому спершу зберігаємо зміни.
      if (!(await saveBeforeLeave()))
        throw new ApiError("offline", "Спершу потрібно зберегти проєкт");
      const advice = await api<Advice>(path, "POST", { prompt }, AI_TIMEOUT_MS);
      setItems((list) => [...list, advice]);
      setText("");
    } catch (e) {
      setText(prompt);
      setError(problem(e));
    } finally {
      setPending(null);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(text.trim());
  };

  return (
    <section
      aria-label="AI-порадник"
      className="absolute top-3 right-3 bottom-3 w-[min(320px,calc(100%-24px))] z-40 flex flex-col rounded-panel border border-accent-line bg-surface shadow-xl"
    >
      <header className="h-12 shrink-0 pl-4 pr-1.5 flex items-center gap-2 border-b border-line">
        <Sparkles size={18} className="text-accent" />
        <h2 className="flex-1 text-[15px] font-semibold">AI-порадник</h2>
        <IconButton label="Закрити" onClick={onClose}>
          <X size={18} />
        </IconButton>
      </header>

      <div
        role="log"
        aria-label="Розмова з порадником"
        className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-[13px] leading-relaxed"
      >
        <p className="text-ink-2">
          {local
            ? "Порадник працює лише тоді, коли проєкт збережено на сервері. Редактор доступний і без нього."
            : "Порадник бачить розміри кімнати, меблі, двері, вікна й матеріали. AI може помилятися, тож перевіряйте поради."}
        </p>
        {!local && !items.length && pending === null && (
          <div className="flex flex-col items-start gap-1.5">
            {IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => void ask(idea)}
                className="px-3 py-1.5 rounded-control border border-line text-left hover:border-accent-line hover:bg-accent-soft"
              >
                {idea}
              </button>
            ))}
          </div>
        )}
        {items.map((a) => (
          <div key={a.id} className="space-y-2">
            <Bubble>{a.prompt}</Bubble>
            <p className="px-3 py-2 rounded-xl bg-canvas whitespace-pre-wrap break-words">
              {a.response.replaceAll("**", "")}
            </p>
          </div>
        ))}
        {pending !== null && (
          <div className="space-y-2">
            <Bubble>{pending}</Bubble>
            <p role="status" className="text-ink-2">
              Порадник думає…
            </p>
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="px-3 py-2 rounded-control border border-danger/40 bg-danger-soft text-danger"
          >
            {error}. Редактор працює далі.
          </p>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="p-3 border-t border-line flex gap-2">
        <input
          disabled={local}
          aria-label="Запит до AI"
          placeholder="Напишіть запитання…"
          maxLength={PROMPT_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 min-w-0 h-9 px-3 rounded-control border border-line bg-surface text-[13px] placeholder:text-ink-3 focus:border-accent outline-none disabled:bg-canvas"
        />
        <IconButton
          type="submit"
          label="Надіслати"
          disabled={local || pending !== null || !text.trim()}
        >
          <Send size={17} />
        </IconButton>
      </form>
    </section>
  );
}

function Bubble({ children }: { children: string }) {
  return (
    <p className="ml-6 px-3 py-2 rounded-xl bg-accent-soft whitespace-pre-wrap break-words">
      {children}
    </p>
  );
}
