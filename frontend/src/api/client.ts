// Адреса сервера. Під час розробки /api перенаправляє Vite (vite.config.ts).
const BASE = import.meta.env.VITE_API_URL ?? "/api";
const TIMEOUT_MS = 10_000;

/** offline — сервер чи база не відповідають; unauthorized — треба увійти. */
export type ApiErrorKind =
  | "offline"
  | "missing"
  | "unauthorized"
  | "rejected"
  | "server";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  constructor(kind: ApiErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

const OFFLINE = "Сервер недоступний";

export async function api<T>(
  path: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET",
  body?: unknown,
  timeoutMs = TIMEOUT_MS,
): Promise<T> {
  let res: Response;
  let data: unknown = null;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 204) return undefined as T;
    // Не JSON означає, що відповів не наш сервер (проксі або GitHub Pages).
    if (!res.headers.get("content-type")?.includes("application/json"))
      throw new Error(OFFLINE);
    data = await res.json();
  } catch {
    throw new ApiError("offline", OFFLINE);
  }
  if (res.ok) return data as T;
  const message =
    (data as { message?: string } | null)?.message ?? "Помилка сервера";
  if (res.status === 503) throw new ApiError("offline", message);
  if (res.status === 401) throw new ApiError("unauthorized", message);
  if (res.status === 404) throw new ApiError("missing", message);
  throw new ApiError(res.status < 500 ? "rejected" : "server", message);
}
