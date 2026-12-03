import { useMemo } from "react";
import { useRoomStore } from "../store/roomStore";
import type { RoomStore } from "../store/roomStore";
import { findIssues } from "./validation";
import type { Issue } from "./validation";

// Список потрібен кільком компонентам, а рахуємо його один раз на зміну.
let last: {
  key: [
    RoomStore["dimensions"],
    RoomStore["objects"],
    RoomStore["openings"],
  ];
  issues: Issue[];
} | null = null;

function cachedIssues(
  room: RoomStore["dimensions"],
  objects: RoomStore["objects"],
  openings: RoomStore["openings"],
) {
  if (
    last?.key[0] !== room ||
    last.key[1] !== objects ||
    last.key[2] !== openings
  )
    last = {
      key: [room, objects, openings],
      issues: findIssues(room, objects, openings),
    };
  return last.issues;
}

export function useIssues(): Issue[] {
  const room = useRoomStore((s) => s.dimensions);
  const objects = useRoomStore((s) => s.objects);
  const openings = useRoomStore((s) => s.openings);
  return cachedIssues(room, objects, openings);
}

export type Severity = Issue["severity"];

/** Найсерйозніша проблема кожного елемента. */
export function useSeverity(): Map<string, Severity> {
  const issues = useIssues();
  return useMemo(() => {
    const map = new Map<string, Severity>();
    for (const i of issues)
      for (const id of i.ids)
        if (map.get(id) !== "error") map.set(id, i.severity);
    return map;
  }, [issues]);
}

export const SEVERITY_COLOR: Record<Severity, string> = {
  error: "#c62f3b",
  warning: "#b26a00",
};
