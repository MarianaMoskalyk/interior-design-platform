import { useEffect } from "react";
import { beginAction, endAction, redo, undo } from "../store/history";
import { saveProject } from "../store/projectSync";
import { useRoomStore } from "../store/roomStore";
import type { ViewMode } from "./TopBar";
import { GRID_CM, edgeAt } from "./geometry";

export const SHORTCUTS: [keys: string, action: string][] = [
  ["Ctrl + S", "Зберегти"],
  ["Ctrl + Z", "Скасувати"],
  ["Ctrl + Y", "Повторити"],
  ["Ctrl + D", "Дублювати вибране"],
  ["Delete", "Видалити вибране або кут кімнати"],
  ["R", "Повернути меблі на 90°"],
  ["Стрілки", `Посунути на ${GRID_CM} см`],
  ["Shift + стрілки", "Посунути на 1 см"],
  ["Esc", "Зняти вибір"],
  ["V / M / T", "Вибір / рух / поворот"],
  ["L", "Лінійка (на плані)"],
  ["D", "Малювати стіни по точках"],
  ["Enter / Backspace", "Під час малювання: замкнути кімнату / прибрати кут"],
  ["S", "Увімкнути або вимкнути прилипання"],
  ["Shift під час руху", "Тимчасово без прилипання"],
  ["2 / 3", "2D-план / 3D"],
  ["W A S D / стрілки", "Прогулянка: іти; мишею — роззиратися, Esc — вийти"],
  ["?", "Ця підказка"],
];

/** Чи затиснуто Shift: для руху без прилипання. */
export const modifiers = { shift: false };

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function nudge([dx, dy]: [number, number], step: number) {
  const s = useRoomStore.getState();
  const object = s.objects.find((o) => o.id === s.selectedId);
  if (object) {
    s.updateObject(object.id, {
      x: object.x + dx * step,
      y: object.y + dy * step,
    });
    return;
  }
  const opening = s.openings.find((o) => o.id === s.selectedId);
  if (!opening) return;
  const e = edgeAt(opening, s.rooms);
  const along = e.tx * dx + e.ty * dy;
  if (Math.abs(along) < 0.1) return;
  const offset = opening.offset + Math.sign(along) * step;
  s.updateOpening(opening.id, { offset }, true);
}

// Коди клавіш, а не літери: працює і з українською розкладкою.
export function useShortcuts(
  setView: (view: ViewMode) => void,
  openHelp: () => void,
) {
  useEffect(() => {
    let nudging = false;

    const onDown = (e: KeyboardEvent) => {
      modifiers.shift = e.shiftKey;
      const target = e.target as HTMLElement | null;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === "KeyS") {
        e.preventDefault();
        // Значення в полі вводу застосовується, коли поле втрачає фокус.
        if (target?.closest?.("input, textarea")) target.blur();
        if (!e.repeat) void saveProject();
        return;
      }
      if (
        e.isComposing ||
        target?.closest?.("input, textarea, select, [contenteditable]") ||
        document.querySelector("dialog[open]")
      )
        return;
      const s = useRoomStore.getState();
      const done = () => e.preventDefault();

      if (e.ctrlKey || e.metaKey) {
        if (e.altKey) return;
        if (e.code === "KeyZ") {
          done();
          if (e.shiftKey) redo();
          else undo();
        } else if (e.code === "KeyY") {
          done();
          redo();
        } else if (e.code === "KeyD" && s.selectedId) {
          done();
          if (!e.repeat) s.duplicateSelected();
        }
        return;
      }
      if (e.altKey) return;
      // Під час прогулянки літери й стрілки ведуть камеру, Esc — вихід.
      if (s.walking) {
        if (e.code === "Escape") {
          done();
          s.setWalking(false);
        }
        return;
      }

      const arrow = ARROWS[e.code];
      if (arrow) {
        if (!s.selectedId) return;
        done();
        if (!nudging) beginAction();
        nudging = true;
        nudge(arrow, e.shiftKey ? 1 : GRID_CM);
        return;
      }
      if (e.repeat) return;
      if (e.key === "?" || (e.code === "Slash" && e.shiftKey)) {
        done();
        openHelp();
        return;
      }
      // Під час малювання клавіші керують кутами, а не вибором.
      if (s.tool === "draw") {
        if (e.code === "Enter" || e.code === "NumpadEnter") {
          done();
          s.finishDraw();
          return;
        }
        if (e.code === "Backspace" || e.code === "Delete") {
          done();
          s.undoPoint();
          return;
        }
        if (e.code === "Escape") {
          done();
          if (s.draft.length) s.cancelDraw();
          else s.setTool("select");
          return;
        }
      }
      // Масштаб і рух підкладки — Esc повертає звичайний вибір.
      if ((s.tool === "calibrate" || s.tool === "underlay") && e.code === "Escape") {
        done();
        s.setTool("select");
        return;
      }
      switch (e.code) {
        case "Delete":
        case "Backspace":
          if (s.selectedId || s.part?.kind === "corner") {
            done();
            s.removeSelected();
          }
          break;
        case "Escape":
          s.select(null); // знімає вибір і зі стіни чи кута
          break;
        case "KeyR": {
          const o = s.objects.find((x) => x.id === s.selectedId);
          if (o) s.updateObject(o.id, { rotation: o.rotation + 90 });
          break;
        }
        case "KeyV":
          s.setTool("select");
          break;
        case "KeyM":
          s.setTool("move");
          break;
        case "KeyT":
          s.setTool("rotate");
          break;
        case "KeyL":
          setView("2d");
          s.setTool("measure");
          break;
        case "KeyD":
          setView("2d");
          s.setTool("draw");
          break;
        case "KeyS":
          s.toggleSnap();
          break;
        case "Digit2":
        case "Numpad2":
          setView("2d");
          break;
        case "Digit3":
        case "Numpad3":
          setView("3d");
          break;
      }
    };

    const stopNudge = () => {
      if (nudging) endAction();
      nudging = false;
    };
    const onUp = (e: KeyboardEvent) => {
      modifiers.shift = e.shiftKey;
      if (ARROWS[e.code]) stopNudge();
    };
    const onBlur = () => {
      modifiers.shift = false;
      stopNudge();
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      stopNudge();
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [setView, openHelp]);
}
