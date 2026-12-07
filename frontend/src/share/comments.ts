import { api } from "../api/client";

/** Коментар від людини з посиланням для перегляду. */
export interface ProjectComment {
  id: string;
  author: string;
  text: string;
  /** Кімната, про яку коментар; null — про весь проєкт. */
  room_id: string | null;
  /** Власник позначив, що врахував. */
  resolved: boolean;
  created_at: string;
}

export interface NewComment {
  author: string;
  text: string;
  room_id: string | null;
}

export const MAX_AUTHOR = 60;
export const MAX_TEXT = 1000;

const shared = (token: string) =>
  `/shared/${encodeURIComponent(token)}/comments`;
const own = (id: string) => `/projects/${encodeURIComponent(id)}/comments`;

export const sharedComments = (token: string) =>
  api<ProjectComment[]>(shared(token));
export const addComment = (token: string, c: NewComment) =>
  api<ProjectComment>(shared(token), "POST", c);
export const projectComments = (id: string) => api<ProjectComment[]>(own(id));
export const resolveComment = (id: string, commentId: string, resolved: boolean) =>
  api<ProjectComment>(
    `${own(id)}/${encodeURIComponent(commentId)}`,
    "PATCH",
    { resolved },
  );
export const deleteComment = (id: string, commentId: string) =>
  api<void>(`${own(id)}/${encodeURIComponent(commentId)}`, "DELETE");

/** Про що коментар: назва кімнати або «увесь проєкт». */
export function aboutLabel(
  roomId: string | null,
  rooms: { id: string; name: string }[],
) {
  if (roomId === null) return "Увесь проєкт";
  return rooms.find((r) => r.id === roomId)?.name ?? "Кімната, якої вже немає";
}

/** «7 груд., 14:05» — коротко, бо поруч ім'я й текст. */
export const commentTime = (iso: string) =>
  new Date(iso).toLocaleString("uk-UA", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Спершу невраховані, всередині — від старих до нових. */
export const sortComments = (list: ProjectComment[]) =>
  [...list].sort(
    (a, b) =>
      Number(a.resolved) - Number(b.resolved) ||
      a.created_at.localeCompare(b.created_at),
  );

export const openCount = (list: ProjectComment[]) =>
  list.filter((c) => !c.resolved).length;

// Ім'я гостя пам'ятаємо, щоб не вводити щоразу.
const AUTHOR_KEY = "roomplan.commentAuthor";
export const savedAuthor = () => {
  try {
    return localStorage.getItem(AUTHOR_KEY) ?? "";
  } catch {
    return "";
  }
};
export const rememberAuthor = (name: string) => {
  try {
    localStorage.setItem(AUTHOR_KEY, name);
  } catch {
    // приватний режим — просто не пам'ятаємо
  }
};
