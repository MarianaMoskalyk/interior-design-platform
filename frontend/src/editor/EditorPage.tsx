import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { LayoutGrid, SlidersHorizontal, TriangleAlert, X } from "lucide-react";
import {
  closeProject,
  isDirty,
  openLocal,
  openProject,
  useSync,
} from "../store/projectSync";
import type { LoadStatus } from "../store/projectSync";
import { useRoomStore } from "../store/roomStore";
import { Button, IconButton } from "../ui";
import { useWideEditor } from "../ui/useMediaQuery";
import AiPanel from "./AiPanel";
import CalculationPanel from "./CalculationPanel";
import IssuesBanner from "./IssuesBanner";
import LeftPanel from "./LeftPanel";
import Plan2D, { MiniPlan } from "./Plan2D";
import PropertiesPanel from "./PropertiesPanel";
import SceneView from "./SceneView";
import NewRoomModal from "./NewRoomModal";
import ShortcutsModal from "./ShortcutsModal";
import { useShortcuts } from "./shortcuts";
import Toolbar from "./Toolbar";
import TopBar from "./TopBar";
import type { ViewMode } from "./TopBar";

function Notice() {
  const notice = useRoomStore((s) => s.notice);
  const setNotice = useRoomStore((s) => s.setNotice);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice, setNotice]);
  return (
    <div role="status">
      {notice && (
        <div className="pl-3 pr-1 py-1 flex items-center gap-2 rounded-control border border-danger/40 bg-danger-soft text-danger text-[13px] font-medium shadow-lg">
          <TriangleAlert size={17} className="shrink-0" />
          {notice}
          <IconButton
            label="Закрити повідомлення"
            onClick={() => setNotice(null)}
          >
            <X size={16} />
          </IconButton>
        </div>
      )}
    </div>
  );
}

const LOAD_TEXT: Record<
  Exclude<LoadStatus, "ready" | "loading">,
  { title: string; text: string }
> = {
  missing: {
    title: "Проєкт не знайдено",
    text: "Можливо, його видалили або посилання неправильне.",
  },
  damaged: {
    title: "Дані проєкту пошкоджено",
    text: "Відкрити його не вдалося. Решта ваших проєктів не постраждала.",
  },
  offline: {
    title: "Сервер недоступний",
    text: "Можна відкрити приклад кімнати, але зміни не збережуться.",
  },
  failed: {
    title: "Не вдалося відкрити проєкт",
    text: "На сервері сталася помилка. Спробуйте ще раз.",
  },
};

function LoadScreen({ id, status }: { id: string; status: LoadStatus }) {
  const navigate = useNavigate();
  const info =
    status === "ready" || status === "loading" ? null : LOAD_TEXT[status];
  return (
    <main className="h-full grid place-items-center p-6 bg-canvas text-ink font-sans text-center">
      {info ? (
        <div role="alert" className="max-w-md">
          <TriangleAlert size={36} className="mx-auto mb-3 text-danger" />
          <h1 className="mb-2 text-[18px] font-semibold">{info.title}</h1>
          <p className="mb-5 text-[14px] text-ink-2">{info.text}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {(status === "offline" || status === "failed") && (
              <Button variant="primary" onClick={() => void openProject(id)}>
                Спробувати ще раз
              </Button>
            )}
            {status === "offline" && (
              <Button onClick={openLocal}>Працювати без збереження</Button>
            )}
            <Button onClick={() => navigate("/dashboard")}>
              До моїх проєктів
            </Button>
          </div>
        </div>
      ) : (
        <p role="status" className="text-[14px] text-ink-2">
          Завантаження проєкту…
        </p>
      )}
    </main>
  );
}

export default function EditorPage() {
  const { id = "" } = useParams();
  const status = useSync((s) => s.load);
  useEffect(() => {
    void openProject(id);
    const warn = (e: BeforeUnloadEvent) => {
      if (isDirty()) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      closeProject();
    };
  }, [id]);
  return status === "ready" ? (
    <Workspace />
  ) : (
    <LoadScreen id={id} status={status} />
  );
}

function Workspace() {
  const [view, setView] = useState<ViewMode>("3d");
  // Прогулянка буває лише в 3D.
  useEffect(() => {
    if (view === "2d") useRoomStore.getState().setWalking(false);
  }, [view]);
  const [aiOpen, setAiOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const openHelp = useCallback(() => setHelpOpen(true), []);
  useShortcuts(setView, openHelp);
  const [roomOpen, setRoomOpen] = useState(false);
  // Підкладку ставлять лише на 2D-плані: відкриваємо його самі.
  const tool = useRoomStore((s) => s.tool);
  const [lastTool, setLastTool] = useState(tool);
  if (tool !== lastTool) {
    setLastTool(tool);
    if (tool === "calibrate" || tool === "underlay") setView("2d");
  }

  // На вузькому екрані бічні панелі відкриваються знизу по черзі.
  const wide = useWideEditor();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  if (wide && sheet) setSheet(null);
  // Предмет додано з каталогу — ховаємо панель, щоб його було видно.
  const objectCount = useRoomStore((s) => s.objects.length);
  const [lastCount, setLastCount] = useState(objectCount);
  if (objectCount !== lastCount) {
    setLastCount(objectCount);
    if (objectCount > lastCount && sheet === "catalog") setSheet(null);
  }
  const addRoom = () => {
    setSheet(null);
    setRoomOpen(true);
  };

  const catalog = <LeftPanel onAddRoom={addRoom} />;
  const properties = (
    <>
      <PropertiesPanel onAddRoom={addRoom} />
      <CalculationPanel />
    </>
  );

  return (
    <div className="h-full flex flex-col overflow-x-auto bg-canvas text-ink font-sans">
      <div className={`${wide ? "min-w-[1080px]" : ""} flex-1 min-h-0 flex flex-col`}>
        <TopBar
          view={view}
          onView={setView}
          aiOpen={aiOpen}
          onToggleAi={() => setAiOpen((v) => !v)}
          onHelp={openHelp}
          compact={!wide}
        />
        <div
          className={
            wide
              ? "flex-1 min-h-0 p-2 gap-2 grid grid-cols-[300px_minmax(0,1fr)_320px]"
              : "flex-1 min-h-0 p-2 flex flex-col"
          }
        >
          {wide && catalog}

          <main
            aria-label="Робоча область"
            className="relative flex-1 min-h-0 overflow-hidden rounded-panel border border-line bg-surface"
          >
            {/* Сцену не розмонтовуємо, щоб камера не скидалася. */}
            <div
              className={`absolute inset-0 ${view === "3d" ? "" : "invisible"}`}
            >
              <SceneView onPlan={() => setView("2d")} />
            </div>
            {view === "2d" ? (
              <Plan2D />
            ) : (
              // На телефоні план відкриває перемикач 2D/3D угорі.
              wide && <MiniPlan onOpen={() => setView("2d")} />
            )}
            <div
              className={`absolute z-30 w-max space-y-1.5 ${
                wide
                  ? "max-w-[min(420px,calc(100%-230px))]"
                  : "max-w-[calc(100%-24px)]"
              } ${view === "2d" ? "top-9 left-9" : "top-3 left-3"}`}
            >
              <Notice />
              <IssuesBanner />
            </div>
            <Toolbar view={view} />
            {aiOpen && <AiPanel onClose={() => setAiOpen(false)} />}
          </main>

          {wide && (
            <aside
              aria-label="Властивості й розрахунок"
              className="min-h-0 overflow-y-auto space-y-2"
            >
              {properties}
            </aside>
          )}
        </div>
        {!wide && <SheetTabs sheet={sheet} onSheet={setSheet} />}
      </div>
      {!wide && sheet && (
        <BottomSheet
          title={SHEET_TITLE[sheet]}
          onClose={() => setSheet(null)}
        >
          {sheet === "catalog" ? (
            <div className="flex-1 min-h-0 flex flex-col *:flex-1">{catalog}</div>
          ) : (
            <div className="space-y-2">{properties}</div>
          )}
        </BottomSheet>
      )}
      {helpOpen && <ShortcutsModal onClose={() => setHelpOpen(false)} />}
      {roomOpen && <NewRoomModal onClose={() => setRoomOpen(false)} />}
    </div>
  );
}

type Sheet = "catalog" | "properties";

const SHEET_TITLE: Record<Sheet, string> = {
  catalog: "Каталог",
  properties: "Властивості й розрахунок",
};

/** Нижні вкладки телефона: каталог і властивості вибраного. */
function SheetTabs({
  sheet,
  onSheet,
}: {
  sheet: Sheet | null;
  onSheet: (s: Sheet | null) => void;
}) {
  const selected = useRoomStore((s) => s.selectedId !== null);
  const tab = (id: Sheet, label: string, icon: ReactNode, dot = false) => (
    <button
      type="button"
      aria-pressed={sheet === id}
      onClick={() => onSheet(sheet === id ? null : id)}
      className={`h-12 flex-1 flex items-center justify-center gap-2 rounded-control text-[14px] font-medium ${
        sheet === id ? "bg-accent-soft text-accent-strong" : "text-ink-2 hover:bg-canvas"
      }`}
    >
      {icon}
      {label}
      {dot && (
        <span className="size-2 rounded-full bg-accent">
          <span className="sr-only">: є вибраний об'єкт</span>
        </span>
      )}
    </button>
  );
  return (
    <nav
      aria-label="Панелі редактора"
      className="shrink-0 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1 flex gap-2 bg-surface border-t border-line"
    >
      {tab("catalog", "Каталог", <LayoutGrid size={18} />)}
      {tab("properties", "Властивості", <SlidersHorizontal size={18} />, selected)}
    </nav>
  );
}

/** Панель, що висувається знизу; сцену над нею видно й можна закрити дотиком. */
function BottomSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Закрити панель"
        onClick={onClose}
        className="flex-1 min-h-[20dvh] bg-ink/25"
      />
      <section
        role="dialog"
        aria-label={title}
        className="h-[72dvh] flex flex-col rounded-t-[20px] bg-canvas shadow-[0_-12px_32px_-16px_rgb(29_32_48/0.35)]"
      >
        <header className="shrink-0 h-12 pl-4 pr-2 flex items-center gap-2 border-b border-line">
          <h2 className="flex-1 text-[15px] font-semibold">{title}</h2>
          <IconButton label="Закрити" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="flex-1 min-h-0 p-2 flex flex-col overflow-y-auto">
          {children}
        </div>
      </section>
    </div>
  );
}
