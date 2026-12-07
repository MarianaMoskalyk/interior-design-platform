import { useEffect, useId, useState } from "react";
import { CircleCheck, MessageSquare } from "lucide-react";
import { ApiError } from "../api/client";
import { Button } from "../ui";
import {
  MAX_AUTHOR,
  MAX_TEXT,
  aboutLabel,
  addComment,
  commentTime,
  rememberAuthor,
  savedAuthor,
  sharedComments,
} from "./comments";
import type { ProjectComment } from "./comments";

const field =
  "w-full px-3 rounded-control border border-line bg-canvas text-[14px] outline-none focus:border-accent";

export function CommentItem({
  c,
  rooms,
  children,
}: {
  c: ProjectComment;
  rooms: { id: string; name: string }[];
  children?: React.ReactNode;
}) {
  return (
    <li
      className={`rounded-control border border-line p-3 ${c.resolved ? "bg-canvas text-ink-2" : "bg-surface"}`}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px]">
        <b className="text-ink">{c.author}</b>
        <span className="text-ink-2">{commentTime(c.created_at)}</span>
        <span className="rounded-full bg-accent-soft px-2 text-[12px] text-accent-strong">
          {aboutLabel(c.room_id, rooms)}
        </span>
        {c.resolved && (
          <span className="inline-flex items-center gap-1 text-[12px] text-success">
            <CircleCheck size={13} /> Враховано
          </span>
        )}
      </div>
      <p className="mt-1 whitespace-pre-line break-words text-[14px]">{c.text}</p>
      {children}
    </li>
  );
}

/** Коментарі на сторінці перегляду: читати й писати може кожен із посиланням. */
export default function SharedComments({
  token,
  rooms,
}: {
  token: string;
  rooms: { id: string; name: string }[];
}) {
  const id = useId();
  const [list, setList] = useState<ProjectComment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [author, setAuthor] = useState(savedAuthor);
  const [text, setText] = useState("");
  const [room, setRoom] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let active = true;
    sharedComments(token).then(
      (r) => active && setList(r),
      () => active && setError("Не вдалося завантажити коментарі"),
    );
    return () => {
      active = false;
    };
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !author.trim() || !text.trim()) return;
    setBusy(true);
    setError(null);
    setSent(false);
    try {
      const c = await addComment(token, {
        author,
        text,
        room_id: room || null,
      });
      setList((l) => [...(l ?? []), c]);
      rememberAuthor(c.author);
      setText("");
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Сталася помилка");
    }
    setBusy(false);
  };

  return (
    <section aria-labelledby={`${id}-h`} className="mt-8">
      <h2
        id={`${id}-h`}
        className="mb-1 flex items-center gap-2 text-[20px] font-semibold"
      >
        <MessageSquare size={20} className="text-accent" />
        Коментарі
      </h2>
      <p className="mb-4 text-[14px] text-ink-2">
        Підкажіть автору проєкту, що змінити: його побачить лише він і ті, хто
        має це посилання.
      </p>

      {list === null && !error && (
        <p role="status" className="text-[14px] text-ink-2">
          Завантаження…
        </p>
      )}
      {list && list.length === 0 && (
        <p className="text-[14px] text-ink-2">Поки що коментарів немає.</p>
      )}
      {list && list.length > 0 && (
        <ul className="mb-5 space-y-2">
          {list.map((c) => (
            <CommentItem key={c.id} c={c} rooms={rooms} />
          ))}
        </ul>
      )}

      <form
        onSubmit={(e) => void submit(e)}
        className="mt-4 grid gap-3 rounded-panel border border-line p-4 sm:grid-cols-2"
      >
        <label className="grid gap-1 text-[13px] font-medium">
          Ваше ім'я
          <input
            required
            maxLength={MAX_AUTHOR}
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            autoComplete="name"
            className={`${field} h-10`}
          />
        </label>
        <label className="grid gap-1 text-[13px] font-medium">
          Про що
          <select
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            className={`${field} h-10`}
          >
            <option value="">Увесь проєкт</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[13px] font-medium sm:col-span-2">
          Коментар
          <textarea
            required
            rows={3}
            maxLength={MAX_TEXT}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setSent(false);
            }}
            placeholder="Наприклад: розетку біля дивана краще зробити вище"
            className={`${field} py-2 resize-y`}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button
            type="submit"
            variant="primary"
            disabled={busy || !author.trim() || !text.trim()}
            className="h-10"
          >
            Надіслати
          </Button>
          <p role="status" className="text-[13px] text-success">
            {sent && "Коментар надіслано"}
          </p>
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
