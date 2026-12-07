import { useRoomStore } from "./roomStore";
import type { SceneSlice } from "./roomStore";

// Історія зберігає знімки сцени. Об'єкти сцени незмінні, тому знімок —
// це лише посилання. Перетягування об'єднується в один крок через
// beginAction / endAction.
const LIMIT = 100;
let past: SceneSlice[] = [];
let future: SceneSlice[] = [];
let restoring = false;
let action: { base: SceneSlice } | null = null;

const snapshot = (s: SceneSlice): SceneSlice => ({
  rooms: s.rooms,
  objects: s.objects,
  openings: s.openings,
  floors: s.floors,
  activeFloorId: s.activeFloorId,
  others: s.others,
  roof: s.roof,
  underlays: s.underlays,
});

const sameRefs = (a: SceneSlice, b: SceneSlice) =>
  a.rooms === b.rooms &&
  a.objects === b.objects &&
  a.openings === b.openings &&
  a.floors === b.floors &&
  a.activeFloorId === b.activeFloorId &&
  a.others === b.others &&
  a.roof === b.roof &&
  a.underlays === b.underlays;

const sameValue = (a: SceneSlice, b: SceneSlice) =>
  JSON.stringify(snapshot(a)) === JSON.stringify(snapshot(b));

function publish() {
  useRoomStore.setState({
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  });
}

function push(base: SceneSlice, now: SceneSlice) {
  if (sameRefs(base, now) || sameValue(base, now)) return;
  past = [...past, snapshot(base)].slice(-LIMIT);
  future = [];
  publish();
}

useRoomStore.subscribe((now, before) => {
  if (restoring || action || sameRefs(now, before)) return;
  push(before, now);
});

/** Початок тривалої дії (перетягування, утримання клавіші). */
export function beginAction() {
  endAction();
  action = { base: snapshot(useRoomStore.getState()) };
}

export function endAction() {
  if (!action) return;
  const { base } = action;
  action = null;
  push(base, useRoomStore.getState());
}

function restore(target: SceneSlice) {
  const { selectedId, activeRoomId } = useRoomStore.getState();
  const exists = [...target.objects, ...target.openings].some(
    (o) => o.id === selectedId,
  );
  restoring = true;
  useRoomStore.setState({
    ...target,
    selectedId: exists ? selectedId : null,
    activeRoomId: target.rooms.some((r) => r.id === activeRoomId)
      ? activeRoomId
      : (target.rooms[0]?.id ?? ""),
    part: null, // номери стін могли змінитися
    notice: null,
  });
  restoring = false;
  publish();
}

export function undo() {
  if (action) return; // посеред перетягування
  const target = past[past.length - 1];
  if (!target) return;
  past = past.slice(0, -1);
  future = [...future, snapshot(useRoomStore.getState())];
  restore(target);
}

export function redo() {
  if (action) return;
  const target = future[future.length - 1];
  if (!target) return;
  future = future.slice(0, -1);
  past = [...past, snapshot(useRoomStore.getState())];
  restore(target);
}

/** Після завантаження іншого проєкту. */
export function resetHistory() {
  past = [];
  future = [];
  action = null;
  publish();
}
