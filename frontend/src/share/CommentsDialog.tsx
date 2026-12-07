import { useEffect, useState } from "react";
import { Check, RotateCcw, Trash2 } from "lucide-react";
import { ApiError } from "../api/client";
import { noteAuthError } from "../store/auth";
import { useBuilding } from "../store/useBuilding";
import { Button, Modal } from "../ui";
import { CommentItem } from "./SharedComments";
import {
  deleteComment,
  projectComments,
  resolveComment,
  sortComments,
} from "./comments";
import type { ProjectComment } from "./comments";

/** Коментарі гостей для власника: позначити врахованим або видалити. */
export default function CommentsDialog({
  projectId,
  comments,
  onChange,
  onShare,
  onClose,
}: {
  projectId: string;
  comments: ProjectComment[] | null;
  onChange: (list: ProjectComment[]) => void;
  onShare: () => void;
  onClose: () => void;
}) {
  const { rooms } = useBuilding();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = comments ?? [];
  const [attempt, setAttempt] = useState(0);

  // Відкрили — підтягуємо свіжі: гості могли написати щойно.
  useEffect(() => {
    let active = true;
    projectComments(projectId).then(
      (r) => active && onChange(r),
      (e: unknown) => {
        if (!active) return;
        noteAuthError(e);
        setError(e instanceof ApiError ? e.message : "Сталася помилка");
      },
    );
    return () => {
      active = false;
    };
  }, [projectId, onChange, attempt]);

  const run = async (id: string, work: () => Promise<ProjectComment[]>) => {
    if (busy) return;
    setBusy(id);
    setError(null);
    try {
      onChange(await work());
    } catch (e) {
      noteAuthError(e);
      setError(e instanceof ApiError ? e.message : "Сталася помилка");
    }
    setBusy(null);
  };
  const toggle = (c: ProjectComment) =>
    run(c.id, async () => {
      const next = await resolveComment(projectId, c.id, !c.resolved);
      return list.map((x) => (x.id === c.id ? next : x));
    });
  const remove = (c: ProjectComment) => {
    if (!window.confirm(`Видалити коментар від ${c.author}?`)) return;
    void run(c.id, async () => {
      await deleteComment(projectId, c.id);
      return list.filter((x) => x.id !== c.id);
    });
  };

  return (
    <Modal title="Коментарі до проєкту" onClose={onClose} wide>
      {comments === null && !error && (
        <p role="status" className="text-[14px] text-ink-2">
          Завантаження…
        </p>
      )}
      {comments && list.length === 0 && (
        <div className="text-[14px] leading-relaxed">
          <p>
            Коментарів поки немає. Поділіться посиланням із майстром,
            дизайнером чи рідними — вони зможуть написати, що змінити, без
            акаунта.
          </p>
          <Button variant="primary" className="mt-4 h-10" onClick={onShare}>
            Поділитися
          </Button>
        </div>
      )}
      {list.length > 0 && (
        <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
          {sortComments(list).map((c) => (
            <CommentItem key={c.id} c={c} rooms={rooms}>
              <div className="mt-2 flex gap-2">
                <Button
                  disabled={busy !== null}
                  onClick={() => void toggle(c)}
                  className="h-8"
                >
                  {c.resolved ? (
                    <>
                      <RotateCcw size={14} /> Повернути
                    </>
                  ) : (
                    <>
                      <Check size={14} /> Враховано
                    </>
                  )}
                </Button>
                <Button
                  disabled={busy !== null}
                  onClick={() => remove(c)}
                  className="h-8 text-danger!"
                >
                  <Trash2 size={14} /> Видалити
                </Button>
              </div>
            </CommentItem>
          ))}
        </ul>
      )}
      {error && (
        <div role="alert" className="mt-3 text-[13px] text-danger">
          {error}
          {comments === null && (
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
