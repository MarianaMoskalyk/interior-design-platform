import { useState } from "react";
import { ChevronDown, TriangleAlert, X } from "lucide-react";
import { useRoomStore } from "../store/roomStore";
import { IconButton } from "../ui";
import { useIssues } from "./useIssues";
import type { Issue } from "./validation";

const TONE: Record<Issue["severity"], string> = {
  error: "border-danger/40 bg-danger-soft text-danger",
  warning: "border-warn/40 bg-warn-soft text-warn",
};

export default function IssuesBanner() {
  const issues = useIssues();
  const select = useRoomStore((s) => s.select);
  const [hidden, setHidden] = useState<string[]>([]);
  const [open, setOpen] = useState(false);

  // Виправлену проблему забуваємо: якщо вона виникне знову, покажемо.
  const stillHidden = hidden.filter((id) => issues.some((i) => i.id === id));
  if (stillHidden.length !== hidden.length) setHidden(stillHidden);

  const visible = issues.filter((i) => !stillHidden.includes(i.id));
  if (!visible.length) return null;
  const shown = open ? visible : visible.slice(0, 1);

  return (
    <ul
      aria-label="Проблеми планування"
      className="space-y-1.5 max-h-64 overflow-y-auto overflow-x-hidden"
    >
      {shown.map((issue) => (
        <li
          key={issue.id}
          className={`pl-3 pr-1 py-1 flex items-center gap-2 rounded-control border text-[13px] font-medium shadow-lg ${TONE[issue.severity]}`}
        >
          <TriangleAlert size={17} className="shrink-0" />
          <button
            type="button"
            disabled={!issue.ids.length}
            onClick={() => select(issue.ids[0])}
            className="flex-1 min-w-0 text-left enabled:hover:underline"
          >
            {issue.message}
          </button>
          <IconButton
            label="Сховати"
            onClick={() => setHidden([...stillHidden, issue.id])}
          >
            <X size={16} />
          </IconButton>
        </li>
      ))}
      {visible.length > 1 && (
        <li>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="h-7 px-2 flex items-center gap-1 rounded-control border border-line bg-surface text-[13px] font-medium text-ink shadow-sm hover:bg-canvas"
          >
            {open ? "Згорнути" : `Ще ${visible.length - 1}`}
            <ChevronDown size={15} className={open ? "rotate-180" : ""} />
          </button>
        </li>
      )}
    </ul>
  );
}
