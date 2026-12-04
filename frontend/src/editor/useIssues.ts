import { useMemo } from "react";
import { useSync } from "../store/projectSync";
import { useRoomStore } from "../store/roomStore";
import type { RoomStore } from "../store/roomStore";
import { findIssues } from "./validation";
import type { Issue } from "./validation";

// Список потрібен кільком компонентам, а рахуємо його один раз на зміну.
let last: {
  key: [
    RoomStore["rooms"],
    RoomStore["objects"],
    RoomStore["openings"],
  ];
  issues: Issue[];
} | null = null;

function cachedIssues(
  rooms: RoomStore["rooms"],
  objects: RoomStore["objects"],
  openings: RoomStore["openings"],
) {
  if (
    last?.key[0] !== rooms ||
    last.key[1] !== objects ||
    last.key[2] !== openings
  )
    last = {
      key: [rooms, objects, openings],
      issues: findIssues(rooms, objects, openings),
    };
  return last.issues;
}

export function useIssues(): Issue[] {
  const rooms = useRoomStore((s) => s.rooms);
  const objects = useRoomStore((s) => s.objects);
  const openings = useRoomStore((s) => s.openings);
  return cachedIssues(rooms, objects, openings);
}

export type Severity = Issue["severity"];

/** Найсерйозніша проблема кожного елемента. */
export function useSeverity(): Map<string, Severity> {
  const issues = useIssues();
  const viewOnly = useSync((s) => s.viewOnly);
  return useMemo(() => {
    const map = new Map<string, Severity>();
    if (viewOnly) return map; // під час перегляду не підсвічуємо
    for (const i of issues)
      for (const id of i.ids)
        if (map.get(id) !== "error") map.set(id, i.severity);
    return map;
  }, [issues, viewOnly]);
}

export const SEVERITY_COLOR: Record<Severity, string> = {
  error: "#c62f3b",
  warning: "#b26a00",
};
