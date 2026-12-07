import { create } from "zustand";
import { ApiError, api } from "../api/client";
import { parseProject, toInput } from "../api/projectData";
import type { EditorScene, SavedScene } from "../api/projectData";
import { splitBuilding } from "./floors";
import { noteAuthError } from "./auth";
import { loadCatalog } from "./catalog";
import { resetHistory } from "./history";
import { useRoomStore } from "./roomStore";

// Завантаження проєкту й автоматичне збереження.
export type LoadStatus =
  | "loading"
  | "ready"
  | "missing"
  | "damaged"
  | "offline"
  | "failed";
export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "local";

interface SyncState {
  load: LoadStatus;
  save: SaveStatus;
  error: string | null;
  /** Перегляд за посиланням: змінювати й зберігати не можна. */
  viewOnly: boolean;
}

export const useSync = create<SyncState>(() => ({
  load: "loading",
  save: "saved",
  error: null,
  viewOnly: false,
}));

const AUTOSAVE_MS = 1500;
const RETRY_MS = 10_000;

const initial = useRoomStore.getState();
let projectId: string | null = null; // null — зберігати нікуди
let saved: EditorScene | null = null; // те, що вже є на сервері
let opening = 0; // номер відкриття: відповіді старих запитів ігноруємо
let running: Promise<boolean> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

const scene = (): EditorScene => {
  const s = useRoomStore.getState();
  return {
    projectName: s.projectName,
    floors: s.floors,
    activeFloorId: s.activeFloorId,
    others: s.others,
    roof: s.roof,
    underlays: s.underlays,
    rooms: s.rooms,
    objects: s.objects,
    openings: s.openings,
  };
};

// Інший поверх — та сама будівля, але простіше зберегти ще раз.
const same = (a: EditorScene, b: EditorScene) =>
  a.projectName === b.projectName &&
  a.floors === b.floors &&
  a.activeFloorId === b.activeFloorId &&
  a.others === b.others &&
  a.roof === b.roof &&
  a.underlays === b.underlays &&
  a.rooms === b.rooms &&
  a.objects === b.objects &&
  a.openings === b.openings;

export const isDirty = () =>
  projectId !== null && saved !== null && !same(saved, scene());

function schedule(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void saveProject(), ms);
}

useRoomStore.subscribe((now, before) => {
  if (!projectId || !saved || same(now, before) || running) return;
  if (isDirty()) {
    useSync.setState({ save: "dirty", error: null });
    schedule(AUTOSAVE_MS);
  } else {
    clearTimeout(timer);
    useSync.setState({ save: "saved", error: null });
  }
});

async function put(id: string, turn: number): Promise<boolean> {
  const current = () => turn === opening;
  const snapshot = scene();
  useSync.setState({ save: "saving", error: null });
  try {
    await api(`/projects/${encodeURIComponent(id)}`, "PUT", toInput(snapshot));
    if (current()) saved = snapshot;
    return true;
  } catch (e) {
    if (current()) {
      const error = e instanceof ApiError ? e : null;
      useSync.setState({
        save: "error",
        error:
          error?.kind === "unauthorized"
            ? "Сеанс завершено. Увійдіть у новій вкладці, і зміни збережуться"
            : (error?.message ?? "Не вдалося зберегти"),
      });
      // Сервер міг просто перезапускатися; помилку в даних повтор не виправить.
      if (!error || ["offline", "server", "unauthorized"].includes(error.kind))
        schedule(RETRY_MS);
    }
    return false;
  }
}

/** true — на сервері лежить поточний стан. */
export async function saveProject(): Promise<boolean> {
  clearTimeout(timer);
  // Дочікуємося попереднього запиту, щоб старіші дані не лягли поверх новіших.
  while (running) await running;
  if (!projectId || !isDirty()) return true;
  const turn = opening;
  const request = put(projectId, turn);
  running = request;
  const ok = await request;
  if (running === request) running = null;
  if (turn !== opening) return ok;
  if (!ok) return false;
  if (isDirty()) {
    useSync.setState({ save: "dirty" });
    schedule(AUTOSAVE_MS);
    return false;
  }
  useSync.setState({ save: "saved", error: null });
  return true;
}

/** Зберігає до кінця, навіть якщо під час запиту щось змінилося. */
export async function saveBeforeLeave(): Promise<boolean> {
  for (let i = 0; i < 3; i++) {
    if (await saveProject()) return true;
    if (useSync.getState().save === "error") return false;
  }
  return false;
}

function show({ projectName, roof, underlays, ...building }: SavedScene) {
  const next = splitBuilding(building);
  useRoomStore.setState({
    projectName,
    roof,
    underlays,
    showRoof: false,
    ...next,
    selectedId: null,
    part: null,
    activeRoomId: next.rooms[0].id,
    tool: "move",
    leftTab: "objects",
    notice: null,
  });
  resetHistory();
}

export const openProject = (id: string) =>
  open(`/projects/${encodeURIComponent(id)}`, id);

export const openShared = (token: string) =>
  open(`/shared/${encodeURIComponent(token)}`, null);

/** id — куди зберігати; null — лише перегляд. */
async function open(path: string, id: string | null) {
  const turn = ++opening;
  projectId = null;
  saved = null;
  useSync.setState({ load: "loading", save: "saved", error: null, viewOnly: id === null });
  // Якщо той самий проєкт ще зберігається, читаємо вже після цього.
  while (running) await running;
  const [project, catalogOk] = await Promise.all([
    api<unknown>(path).catch(
      (e: unknown) => e as ApiError,
    ),
    loadCatalog(),
  ]);
  if (turn !== opening) return;
  if (project instanceof Error) {
    noteAuthError(project);
    const kind = project instanceof ApiError ? project.kind : "server";
    useSync.setState({
      load:
        kind === "offline"
          ? "offline"
          : kind === "missing"
            ? "missing"
            : "failed",
      error: project.message,
    });
    return;
  }
  const parsed = parseProject(project);
  if (!parsed) {
    useSync.setState({ load: "damaged" });
    return;
  }
  show(parsed);
  saved = id === null ? null : scene();
  projectId = id;
  useSync.setState({ load: "ready" });
  if (!catalogOk)
    useRoomStore.setState({
      notice:
        "Каталог недоступний. Показано вбудований, ціни можуть відрізнятися.",
    });
}

/** Сервера немає: даємо приклад кімнати, але нічого не зберігаємо. */
export function openLocal() {
  opening++;
  projectId = null;
  saved = null;
  show({
    projectName: initial.projectName,
    floors: initial.floors,
    roof: initial.roof,
    underlays: [],
    rooms: initial.rooms,
    objects: initial.objects,
    openings: initial.openings,
  });
  useSync.setState({ load: "ready", save: "local", error: null, viewOnly: false });
}

export function closeProject() {
  clearTimeout(timer);
  if (projectId && isDirty()) {
    // Останні зміни дозберігаємо після запиту, який, можливо, ще триває.
    const url = `/projects/${encodeURIComponent(projectId)}`;
    const input = toInput(scene());
    const before = running;
    const request = (async () => {
      await before;
      return api(url, "PUT", input).then(
        () => true,
        () => false,
      );
    })();
    running = request;
    void request.then(() => {
      if (running === request) running = null;
    });
  }
  useSync.setState({ viewOnly: false });
  opening++;
  projectId = null;
  saved = null;
}
