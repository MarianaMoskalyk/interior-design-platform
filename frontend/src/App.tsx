import { Suspense, lazy, useEffect } from "react";
import type { ReactNode } from "react";
import { HashRouter, Link, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import HomePage from "./pages/HomePage";
import EstimatePage from "./estimate/EstimatePage";
import ProjectsPage from "./projects/ProjectsPage";
import LoginPage from "./pages/LoginPage";
import SettingsPage from "./settings/SettingsPage";
import { loadUser, useAuth } from "./store/auth";

// Редактор тягне за собою Three.js, тому вантажимо його окремо.
const AdminPage = lazy(() => import("./admin/AdminPage"));
const CatalogPage = lazy(() => import("./catalog/CatalogPage"));
const SharedPage = lazy(() => import("./share/SharedPage"));
const AiPage = lazy(() => import("./ai/AiPage"));
const HelpPage = lazy(() => import("./help/HelpPage"));
const EditorPage = lazy(() => import("./editor/EditorPage"));
const DrawingsPage = lazy(() => import("./drawings/DrawingsPage"));
const StagesPage = lazy(() => import("./stages/StagesPage"));
const ComparePage = lazy(() => import("./compare/ComparePage"));
const PlannerPage = lazy(() => import("./landing/PlannerPage"));

function OldEditorRedirect() {
  const { projectId = "new" } = useParams();
  return <Navigate to={`/projects/${projectId}`} replace />;
}

/** Без входу відправляє на /login; без сервера пускає, щоб показати причину. */
function RequireAuth({ children }: { children: ReactNode }) {
  const status = useAuth((s) => s.status);
  const { pathname } = useLocation();
  if (status === "loading")
    return <p className="h-full grid place-items-center">Завантаження…</p>;
  if (status === "guest")
    return <Navigate to="/login" replace state={{ from: pathname }} />;
  return children;
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const status = useAuth((s) => s.status);
  const isAdmin = useAuth((s) => s.user?.role === "admin");
  if (isAdmin) return children;
  const offline = status === "offline";
  return (
    <main className="h-full grid place-items-center p-6 text-center">
      <div>
        <h1 className="mb-2 text-[18px] font-semibold">
          {offline ? "Сервер недоступний" : "Немає доступу"}
        </h1>
        <p className="mb-4 text-[14px] text-ink-2">
          {offline
            ? "Оновіть сторінку трохи пізніше."
            : "Ця сторінка лише для адміністратора."}
        </p>
        <Link to="/dashboard" className="text-accent-strong underline">
          До моїх проєктів
        </Link>
      </div>
    </main>
  );
}

export default function App() {
  useEffect(() => {
    void loadUser();
  }, []);
  return (
    <HashRouter>
      <Suspense
        fallback={
          <p className="h-full grid place-items-center">Завантаження…</p>
        }
      >
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/planner" element={<RequireAuth><PlannerPage /></RequireAuth>} />
          <Route path="/dashboard" element={<RequireAuth><ProjectsPage /></RequireAuth>} />
          <Route path="/projects/:id" element={<RequireAuth><EditorPage /></RequireAuth>} />
          <Route path="/estimate/:id?" element={<RequireAuth><EstimatePage /></RequireAuth>} />
          <Route path="/compare/:a?/:b?" element={<RequireAuth><ComparePage /></RequireAuth>} />
          <Route path="/stages/:id?" element={<RequireAuth><StagesPage /></RequireAuth>} />
          <Route path="/drawings/:id?" element={<RequireAuth><DrawingsPage /></RequireAuth>} />
          <Route path="/catalog"element={<RequireAuth><CatalogPage /></RequireAuth>} />
          <Route path="/shared/:token" element={<SharedPage />} />
          <Route path="/ai/:id?" element={<RequireAuth><AiPage /></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/editor/:projectId?" element={<OldEditorRedirect />} />
          <Route path="/admin" element={<RequireAuth><RequireAdmin><AdminPage /></RequireAdmin></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
