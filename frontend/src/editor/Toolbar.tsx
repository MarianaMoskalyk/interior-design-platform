import {
  Contrast,
  Eye,
  House,
  Magnet,
  Moon,
  MousePointer2,
  Move,
  PenLine,
  RotateCw,
  Ruler,
  Trash2,
} from "lucide-react";
import { useRoomStore } from "../store/roomStore";
import { IconButton } from "../ui";
import type { ViewMode } from "./TopBar";

export default function Toolbar({ view }: { view: ViewMode }) {
  const tool = useRoomStore((s) => s.tool);
  const setTool = useRoomStore((s) => s.setTool);
  const showAllWalls = useRoomStore((s) => s.showAllWalls);
  const toggleWalls = useRoomStore((s) => s.toggleWalls);
  const evening = useRoomStore((s) => s.evening);
  const toggleEvening = useRoomStore((s) => s.toggleEvening);
  const shadows = useRoomStore((s) => s.shadows);
  const hasRoof = useRoomStore((s) => s.roof !== null);
  const showRoof = useRoomStore((s) => s.showRoof);
  const toggleRoof = useRoomStore((s) => s.toggleRoof);
  const toggleShadows = useRoomStore((s) => s.toggleShadows);
  const hasSelection = useRoomStore(
    (s) => s.selectedId !== null || s.part?.kind === "corner",
  );
  const removeSelected = useRoomStore((s) => s.removeSelected);
  const snap = useRoomStore((s) => s.snap);
  const toggleSnap = useRoomStore((s) => s.toggleSnap);
  const plan = view === "2d";
  // Інструменти іншого режиму поводяться як звичайний вибір.
  const planTool = tool === "measure" || tool === "draw" || tool === "calibrate" || tool === "underlay";
  const current = plan === planTool || tool === "select" ? tool : "select";
  return (
    <div
      role="toolbar"
      aria-label="Інструменти"
      className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 max-w-[calc(100%-16px)] overflow-x-auto p-1.5 flex gap-1 rounded-panel bg-surface border border-line shadow-lg *:shrink-0"
    >
      <IconButton label="Вибір (V)" active={current === "select"} onClick={() => setTool("select")}>
        <MousePointer2 size={18} />
      </IconButton>
      {plan ? (
        <>
          <IconButton label="Малювати стіни (D)" active={current === "draw"} onClick={() => setTool(current === "draw" ? "select" : "draw")}>
            <PenLine size={18} />
          </IconButton>
          <IconButton label="Лінійка (L)" active={current === "measure"} onClick={() => setTool("measure")}>
            <Ruler size={18} />
          </IconButton>
        </>
      ) : (
        <>
          <IconButton label="Перемістити (M)" active={current === "move"} onClick={() => setTool("move")}>
            <Move size={18} />
          </IconButton>
          <IconButton label="Повернути (T)" active={current === "rotate"} onClick={() => setTool("rotate")}>
            <RotateCw size={18} />
          </IconButton>
          <IconButton label="Показати всі стіни" active={showAllWalls} onClick={toggleWalls}>
            <Eye size={18} />
          </IconButton>
          <IconButton label="Вечір: світять лише лампи" active={evening} onClick={toggleEvening}>
            <Moon size={18} />
          </IconButton>
          <IconButton label={shadows ? "Вимкнути тіні" : "Увімкнути тіні"} active={shadows} onClick={toggleShadows}>
            <Contrast size={18} />
          </IconButton>
          {hasRoof && (
            <IconButton label={showRoof ? "Сховати дах" : "Показати дах"} active={showRoof} onClick={toggleRoof}>
              <House size={18} />
            </IconButton>
          )}
        </>
      )}
      <IconButton label="Видалити вибране (Delete)" disabled={!hasSelection} onClick={removeSelected}>
        <Trash2 size={18} />
      </IconButton>
      <IconButton label="Прилипання до сітки й стін (S)" active={snap} onClick={toggleSnap}>
        <Magnet size={18} />
      </IconButton>
    </div>
  );
}
