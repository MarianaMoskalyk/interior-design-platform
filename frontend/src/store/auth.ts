import { create } from "zustand";
import { ApiError, api } from "../api/client";

export interface User {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
}

/** offline — сервер не відповів, тож невідомо, чи користувач увійшов. */
type AuthStatus = "loading" | "user" | "guest" | "offline";

export const useAuth = create<{ status: AuthStatus; user: User | null }>(
  () => ({ status: "loading", user: null }),
);

const setUser = (user: User | null) =>
  useAuth.setState({ user, status: user ? "user" : "guest" });

export async function loadUser() {
  try {
    setUser((await api<{ user: User | null }>("/auth/me")).user);
  } catch {
    useAuth.setState({ user: null, status: "offline" });
  }
}

/** remember: false — сеанс діє, доки не закриють браузер. */
export async function login(email: string, password: string, remember: boolean) {
  const body = { email, password, remember };
  setUser((await api<{ user: User }>("/auth/login", "POST", body)).user);
}

export async function register(name: string, email: string, password: string) {
  const body = { name, email, password };
  setUser((await api<{ user: User }>("/auth/register", "POST", body)).user);
}

export async function logout() {
  await api("/auth/logout", "POST");
  setUser(null);
}

export async function rename(name: string) {
  setUser((await api<{ user: User }>("/auth/me", "PATCH", { name })).user);
}

export async function changePassword(current: string, password: string) {
  const body = { current, password };
  setUser((await api<{ user: User }>("/auth/password", "PUT", body)).user);
}

export async function deleteAccount(current: string) {
  await api("/auth/me", "DELETE", { current });
  setUser(null);
}

/** Сервер відповів, що сеанс минув: RequireAuth покаже сторінку входу. */
export function noteAuthError(e: unknown) {
  if (e instanceof ApiError && e.kind === "unauthorized") setUser(null);
}
