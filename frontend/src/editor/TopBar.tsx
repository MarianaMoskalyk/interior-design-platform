import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Box,
  CloudOff,
  MoreHorizontal,
  Keyboard,
  Pencil,
  ReceiptText,
  DraftingCompass,
  Redo2,
  Save,
  MessageSquare,
  Share2,
  Sparkles,
  Undo2,
} from "lucide-react";
import { redo, undo } from "../store/history";
import { saveBeforeLeave, saveProject, useSync } from "../store/projectSync";
import type { SaveStatus } from "../store/projectSync";
import { useRoomStore } from "../store/roomStore";
import ShareDialog from "../share/ShareDialog";
import CommentsDialog from "../share/CommentsDialog";
import { openCount, projectComments } from "../share/comments";
import type { ProjectComment } from "../share/comments";
import FloorSwitcher from "./FloorSwitcher";
import { Button, IconButton, Logo, Segmented } from "../ui";
import { Menu } from "../ui/Menu";

export type ViewMode = "2d" | "3d";

function ProjectName() {
  const name = useRoomStore((s) => s.projectName);
  const setName = useRoomStore((s) => s.setProjectName);
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null)
    return (
      <button
        type="button"
        onClick={() => setDraft(name)}
        title="Перейменувати проєкт"
        className="min-w-0 flex items-center gap-2 text-[15px] font-semibold hover:text-accent-strong"
      >
        <span className="truncate">{name}</span>
        <Pencil size={14} className="shrink-0 text-ink-3" />
      </button>
    );

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed) setName(trimmed);
    setDraft(null);
  };
  return (
    <input
      autoFocus
      aria-label="Назва проєкту"
      maxLength={100}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setDraft(null);
      }}
      className="h-9 w-44 px-2 rounded-control border border-accent text-[15px] font-semibold outline-none"
    />
  );
}

const SAVE_TEXT: Record<SaveStatus, string> = {
  saved: "Збережено",
  dirty: "Є незбережені зміни",
  saving: "Зберігаємо…",
  error: "Не збережено",
  local: "Без збереження",
};

function SaveButton({ compact = false }: { compact?: boolean }) {
  const status = useSync((s) => s.save);
  const error = useSync((s) => s.error);
  const failed = status === "error";
  return (
    <>
      <span
        role="status"
        title={error ?? undefined}
        className={`text-[12px] whitespace-nowrap ${failed ? "text-danger font-medium" : "text-ink-2"} ${compact ? "sr-only" : ""}`}
      >
        {SAVE_TEXT[status]}
        {failed && error && <span className="sr-only">: {error}</span>}
      </span>
      <Button
        aria-label="Зберегти"
        title={failed && error ? `${error}. Спробувати ще` : "Зберегти (Ctrl+S)"}
        disabled={status !== "dirty" && !failed}
        onClick={() => void saveProject()}
      >
        {status === "local" ? <CloudOff size={16} /> : <Save size={16} />}
        <span className="hidden 2xl:inline">Зберегти</span>
      </Button>
    </>
  );
}

interface Props {
  view: ViewMode;
  onView: (view: ViewMode) => void;
  aiOpen: boolean;
  onToggleAi: () => void;
  onHelp: () => void;
  /** Вузький екран: дві компактні смуги, рідкісні дії — у меню «Ще». */
  compact?: boolean;
}

export default function TopBar({
  view,
  onView,
  aiOpen,
  onToggleAi,
  onHelp,
  compact = false,
}: Props) {
  const navigate = useNavigate();
  const { id = "" } = useParams();
  const local = useSync((s) => s.save === "local");
  const [sharing, setSharing] = useState(false);
  const [reading, setReading] = useState(false);
  // null — ще не завантажено або сервера немає.
  const [comments, setComments] = useState<ProjectComment[] | null>(null);
  useEffect(() => {
    if (local || !id) return;
    let active = true;
    const load = () =>
      projectComments(id).then(
        (r) => active && setComments(r),
        () => undefined,
      );
    void load();
    // Нові коментарі з'являються, поки власник працює.
    const timer = window.setInterval(() => void load(), 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [id, local]);
  const unread = comments ? openCount(comments) : 0;
  const leave = async (to: string) => {
    if (
      (await saveBeforeLeave()) ||
      window.confirm("Не вдалося зберегти останні зміни. Вийти без них?")
    )
      navigate(to);
  };
  const canUndo = useRoomStore((s) => s.canUndo);
  const canRedo = useRoomStore((s) => s.canRedo);
  const share = () => {
    void saveProject(); // за посиланням видно збережену версію
    setSharing(true);
  };
  const dialogs = (
    <>
      {sharing && (
        <ShareDialog projectId={id} onClose={() => setSharing(false)} />
      )}
      {reading && (
        <CommentsDialog
          projectId={id}
          comments={comments}
          onChange={setComments}
          onShare={() => {
            setReading(false);
            share();
          }}
          onClose={() => setReading(false)}
        />
      )}
    </>
  );
  const history = (
    <>
      <IconButton label="Скасувати (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
        <Undo2 size={18} />
      </IconButton>
      <IconButton label="Повторити (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
        <Redo2 size={18} />
      </IconButton>
    </>
  );
  const viewSwitch = (
    <Segmented
      label="Режим перегляду"
      value={view}
      onChange={onView}
      className={compact ? "w-20" : "w-28"}
      options={[
        { value: "2d", label: "2D" },
        { value: "3d", label: "3D" },
      ]}
    />
  );
  const home = (children: ReactNode) => (
    <Link
      to="/dashboard"
      title="До моїх проєктів"
      aria-label={compact ? "До моїх проєктів" : undefined}
      onClick={(e) => {
        e.preventDefault();
        void leave("/dashboard");
      }}
      className="shrink-0 flex items-center gap-2.5 text-[16px] font-bold"
    >
      {children}
    </Link>
  );

  if (compact)
    return (
      <header className="shrink-0 px-3 py-2 space-y-2 bg-surface border-b border-line">
        <div className="flex items-center gap-2">
          {home(
            <Box size={24} strokeWidth={1.8} aria-hidden className="text-lp-accent" />,
          )}
          <span className="h-6 w-px shrink-0 bg-line" />
          <div className="flex-1 min-w-0 flex">
            <ProjectName />
          </div>
          <SaveButton compact />
          <Button
            variant="primary"
            aria-label="Поділитися"
            disabled={local}
            title={local ? "Без сервера поділитися не можна" : "Поділитися"}
            onClick={share}
          >
            <Share2 size={16} />
          </Button>
          <Menu
            label={unread ? `Ще дії, нових коментарів: ${unread}` : "Ще дії"}
            trigger={
              <>
                <MoreHorizontal size={18} />
                {unread > 0 && (
                  <span className="absolute top-1 right-1 size-2 rounded-full bg-accent" />
                )}
              </>
            }
            triggerClass="relative size-9 grid place-items-center rounded-control border border-line bg-surface hover:bg-canvas"
            items={[
              {
                label: "Кошторис",
                icon: <ReceiptText size={16} />,
                disabled: local,
                onSelect: () => void leave(`/estimate/${encodeURIComponent(id)}`),
              },
              {
                label: "Креслення",
                icon: <DraftingCompass size={16} />,
                disabled: local,
                onSelect: () => void leave(`/drawings/${encodeURIComponent(id)}`),
              },
              {
                label: unread ? `Коментарі (${unread})` : "Коментарі",
                icon: <MessageSquare size={16} />,
                disabled: local,
                onSelect: () => setReading(true),
              },
              {
                label: "Гарячі клавіші",
                icon: <Keyboard size={16} />,
                onSelect: onHelp,
              },
            ]}
          />
        </div>
        <div className="flex items-center gap-1.5">
          {history}
          {viewSwitch}
          <FloorSwitcher />
          <Button
            aria-pressed={aiOpen}
            aria-label="AI-порадник"
            onClick={onToggleAi}
            className="ml-auto"
          >
            <Sparkles size={16} className="text-accent" />
          </Button>
        </div>
        {dialogs}
      </header>
    );

  return (
    <header className="h-16 shrink-0 px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4 bg-surface border-b border-line">
      <div className="min-w-0 flex items-center gap-4">
        {home(<Logo size={24} />)}
        <span className="h-6 w-px shrink-0 bg-line" />
        <ProjectName />
      </div>

      <div className="flex items-center gap-2">
        {history}
        {viewSwitch}
        <FloorSwitcher />
      </div>

      <div className="flex items-center justify-end gap-2">
        <IconButton label="Гарячі клавіші (?)" onClick={onHelp}>
          <Keyboard size={18} />
        </IconButton>
        <SaveButton />
        <Button
          disabled={local}
          title={local ? "Без сервера кошторис недоступний" : "Кошторис"}
          aria-label="Кошторис"
          onClick={() => void leave(`/estimate/${encodeURIComponent(id)}`)}
        >
          <ReceiptText size={16} />
          <span className="hidden 2xl:inline">Кошторис</span>
        </Button>
        <Button
          disabled={local}
          title={local ? "Без сервера креслення недоступні" : "Креслення для майстрів"}
          aria-label="Креслення"
          onClick={() => void leave(`/drawings/${encodeURIComponent(id)}`)}
        >
          <DraftingCompass size={16} />
          <span className="hidden 2xl:inline">Креслення</span>
        </Button>
        <Button aria-pressed={aiOpen} onClick={onToggleAi}>
          <Sparkles size={16} className="text-accent" />
          AI-порадник
        </Button>
        <Button
          disabled={local}
          title={local ? "Без сервера коментарів немає" : "Коментарі за посиланням"}
          aria-label={unread ? `Коментарі, не враховано: ${unread}` : "Коментарі"}
          onClick={() => setReading(true)}
          className="relative"
        >
          <MessageSquare size={16} />
          {unread > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 grid place-items-center rounded-full bg-accent text-[11px] font-semibold text-white">
              {unread}
            </span>
          )}
        </Button>
        <Button
          variant="primary"
          aria-label="Поділитися"
          disabled={local}
          title={local ? "Без сервера поділитися не можна" : "Поділитися"}
          onClick={share}
        >
          <Share2 size={16} />
          <span className="hidden xl:inline">Поділитися</span>
        </Button>
      </div>
      {dialogs}
    </header>
  );
}
