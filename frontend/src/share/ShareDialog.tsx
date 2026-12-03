import { useEffect, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { ApiError, api } from "../api/client";
import { noteAuthError } from "../store/auth";
import { Button, Modal } from "../ui";
import { isLocalHost, shareUrl } from "./shareUrl";

interface Props {
  projectId: string;
  onClose: () => void;
}

export default function ShareDialog({ projectId, onClose }: Props) {
  const path = `/projects/${encodeURIComponent(projectId)}/share`;
  // undefined — ще не знаємо; null — доступ вимкнено.
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const fail = (e: unknown) => {
    noteAuthError(e);
    setError(e instanceof ApiError ? e.message : "Сталася помилка");
  };

  useEffect(() => {
    let active = true;
    api<{ share_token: string | null }>(path).then(
      (r) => active && setToken(r.share_token),
      (e: unknown) => active && fail(e),
    );
    return () => {
      active = false;
    };
  }, [path, attempt]);

  const change = async (is_shared: boolean) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setCopied(null);
    try {
      const r = await api<{ share_token: string | null }>(path, "PUT", {
        is_shared,
      });
      setToken(r.share_token);
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("Посилання скопійовано");
    } catch {
      input.current?.select();
      setCopied("Натисніть Ctrl+C, щоб скопіювати");
    }
  };

  return (
    <Modal title="Поділитися проєктом" onClose={onClose}>
      {token === undefined && !error && (
        <p role="status" className="text-[14px] text-ink-2">
          Завантаження…
        </p>
      )}

      {token === null && (
        <>
          <p className="text-[14px] leading-relaxed">
            Створіть посилання, і люди без акаунта зможуть переглянути проєкт у
            3D та його кошторис. Змінити нічого не зможуть.
          </p>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => void change(true)}
            className="mt-4 w-full h-10"
          >
            Створити посилання
          </Button>
        </>
      )}

      {token && (
        <>
          <p className="mb-3 text-[14px] leading-relaxed">
            Проєкт бачать усі, хто має це посилання. Їм видно останню збережену
            версію і ваші ціни.
          </p>
          <div className="flex gap-2">
            <input
              ref={input}
              readOnly
              aria-label="Посилання на проєкт"
              value={shareUrl(token)}
              onFocus={(e) => e.target.select()}
              className="flex-1 min-w-0 h-10 px-3 rounded-control border border-line bg-canvas text-[13px] outline-none focus:border-accent"
            />
            <Button
              variant="primary"
              className="h-10"
              onClick={() => void copy(shareUrl(token))}
            >
              <Copy size={16} /> Копіювати
            </Button>
          </div>
          <p role="status" className="mt-2 min-h-5 text-[13px] text-accent-strong">
            {copied}
          </p>
          {isLocalHost(location.hostname) && (
            <p className="mb-3 px-3 py-2 rounded-control bg-warn-soft text-[13px] text-warn">
              Сайт запущено на вашому комп'ютері, тому посилання відкриється
              лише на ньому.
            </p>
          )}
          <Button
            disabled={busy}
            onClick={() => void change(false)}
            className="w-full text-danger!"
          >
            Закрити доступ
          </Button>
          <p className="mt-2 text-[12px] text-ink-2">
            Після цього посилання перестане працювати назавжди.
          </p>
        </>
      )}

      {error && (
        <div role="alert" className="mt-3 text-[13px] text-danger">
          {error}
          {token === undefined && (
            <Button
              className="ml-3"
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
    </Modal>
  );
}
