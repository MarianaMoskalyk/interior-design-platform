import { useEffect, useState } from "react";
import { ApiError, api } from "../api/client";

export interface Advice {
  id: string;
  prompt: string;
  response: string;
}

const AI_TIMEOUT_MS = 40_000; // сервер чекає на AI до 30 с
export const PROMPT_MAX = 1000;
export const IDEAS = [
  "Як краще розставити меблі?",
  "Які кольори підійдуть для цієї кімнати?",
  "Як зменшити вартість матеріалів?",
];

const problem = (e: unknown) =>
  e instanceof ApiError ? e.message : "Порадник недоступний";

// Ключ на сервері не змінюється без перезапуску, тому питаємо один раз.
let status: Promise<boolean | null> | null = null;
export function loadAiStatus() {
  status ??= api<{ configured: boolean }>("/ai/status").then(
    (s) => s.configured,
    () => {
      status = null; // спробуємо ще раз наступного разу
      return null;
    },
  );
  return status;
}

/** Чи підключено AI: null — ще невідомо або сервер не відповів. */
export function useAiStatus() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    void loadAiStatus().then((c) => active && setConfigured(c));
    return () => {
      active = false;
    };
  }, []);
  return configured;
}

/**
 * Розмова з порадником про один проєкт. Для іншого проєкту компонент
 * створюється заново (key), тож стан не скидаємо.
 * beforeAsk — наприклад, зберегти зміни, щоб AI бачив актуальну кімнату.
 */
export function useAdvice(
  projectId: string,
  enabled: boolean,
  beforeAsk?: () => Promise<boolean>,
) {
  const [items, setItems] = useState<Advice[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const path = `/projects/${encodeURIComponent(projectId)}/ai-advice`;

  useEffect(() => {
    if (!enabled || !projectId) return;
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
  }, [path, enabled, projectId]);

  /** true — відповідь отримано. */
  const ask = async (prompt: string) => {
    if (!prompt || pending !== null) return false;
    setPending(prompt);
    setError(null);
    try {
      if (beforeAsk && !(await beforeAsk()))
        throw new ApiError("offline", "Спершу потрібно зберегти проєкт");
      const advice = await api<Advice>(path, "POST", { prompt }, AI_TIMEOUT_MS);
      setItems((list) => [...list, advice]);
      return true;
    } catch (e) {
      setError(problem(e));
      return false;
    } finally {
      setPending(null);
    }
  };

  return { items, pending, error, ask };
}
