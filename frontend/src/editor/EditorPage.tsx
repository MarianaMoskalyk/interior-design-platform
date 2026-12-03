import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { TriangleAlert, X } from "lucide-react";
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
import AiPanel from "./AiPanel";
import CalculationPanel from "./CalculationPanel";
import IssuesBanner from "./IssuesBanner";
import LeftPanel from "./LeftPanel";
import Plan2D, { MiniPlan } from "./Plan2D";
import PropertiesPanel from "./PropertiesPanel";
import Room3DScene from "./Room3DScene";
import RoomSettingsModal from "./RoomSettingsModal";
import ShortcutsModal from "./ShortcutsModal";
import { useShortcuts } from "./shortcuts";
import Toolbar from "./Toolbar";
import TopBar from "./TopBar";
import type { ViewMode } from "./TopBar";

const hasWebGL = (() => {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
})();

function NoWebGL({ onPlan }: { onPlan: () => void }) {
  return (
    <div className="size-full grid place-items-center p-6 text-center">
      <div>
        <p className="mb-4 text-[14px]">
          Цей пристрій або браузер не підтримує 3D (WebGL).
          <br />
          Скористайтеся 2D-планом.
        </p>
        <Button variant="primary" onClick={onPlan}>
          Відкрити 2D-план
        </Button>
      </div>
    </div>
  );
}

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
  const [aiOpen, setAiOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const openHelp = useCallback(() => setHelpOpen(true), []);
  useShortcuts(setView, openHelp);
  const [roomOpen, setRoomOpen] = useState(false);

  return (
    <div className="h-full flex flex-col overflow-x-auto bg-canvas text-ink font-sans">
      <div className="min-w-[1080px] flex-1 min-h-0 flex flex-col">
        <TopBar
          view={view}
          onView={setView}
          aiOpen={aiOpen}
          onToggleAi={() => setAiOpen((v) => !v)}
          onHelp={openHelp}
        />
        <div className="flex-1 min-h-0 p-2 gap-2 grid grid-cols-[300px_minmax(0,1fr)_320px]">
          <LeftPanel onEditRoom={() => setRoomOpen(true)} />

          <main
            aria-label="Робоча область"
            className="relative min-h-0 overflow-hidden rounded-panel border border-line bg-surface"
          >
            {/* Сцену не розмонтовуємо, щоб камера не скидалася. */}
            <div
              className={`absolute inset-0 ${view === "3d" ? "" : "invisible"}`}
            >
              {hasWebGL ? (
                <Room3DScene />
              ) : (
                <NoWebGL onPlan={() => setView("2d")} />
              )}
            </div>
            {view === "2d" ? (
              <Plan2D />
            ) : (
              <MiniPlan onOpen={() => setView("2d")} />
            )}
            <div className={`absolute z-30 w-max max-w-[min(420px,calc(100%-230px))] space-y-1.5 ${view === "2d" ? "top-9 left-9" : "top-3 left-3"}`}>
              <Notice />
              <IssuesBanner />
            </div>
            <Toolbar view={view} />
            {aiOpen && <AiPanel onClose={() => setAiOpen(false)} />}
          </main>

          <aside
            aria-label="Властивості й розрахунок"
            className="min-h-0 overflow-y-auto space-y-2"
          >
            <PropertiesPanel onEditRoom={() => setRoomOpen(true)} />
            <CalculationPanel />
          </aside>
        </div>
      </div>
      {helpOpen && <ShortcutsModal onClose={() => setHelpOpen(false)} />}
      {roomOpen && <RoomSettingsModal onClose={() => setRoomOpen(false)} />}
    </div>
  );
}
