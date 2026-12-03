import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Clock, LogOut, Trash2, Box } from "lucide-react";
import { ApiError, api } from "../api/client";
import { emptyProject } from "../api/projectData";
import { logout, noteAuthError, useAuth } from "../store/auth";
import { num } from "../editor/format";
import type { ProjectSummary } from "../api/projectData";

const problem = (e: unknown) =>
  e instanceof ApiError ? e.message : "Сталася помилка";

export default function DashboardPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const user = useAuth((s) => s.user);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    api<ProjectSummary[]>("/projects").then(
      (list) => active && setProjects(list),
      (e: unknown) => {
        noteAuthError(e);
        if (active) setError(problem(e));
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (e) {
      setError(problem(e));
    }
  };

  const handleCreateNew = async () => {
    setCreating(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>(
        "/projects",
        "POST",
        emptyProject(),
      );
      navigate(`/projects/${id}`);
    } catch (e) {
      noteAuthError(e);
      setError(problem(e));
      setCreating(false);
    }
  };

  const handleDeleteProject = async (project: ProjectSummary) => {
    if (!window.confirm(`Видалити проєкт «${project.name}» назавжди?`)) return;
    setError(null);
    try {
      await api(`/projects/${encodeURIComponent(project.id)}`, "DELETE");
      setProjects((list) => list?.filter((p) => p.id !== project.id) ?? null);
    } catch (e) {
      noteAuthError(e);
      setError(problem(e));
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F2F5] text-slate-800 flex flex-col">
      {/* Шапка дашборду */}
      <header className="bg-white px-8 h-16 flex items-center justify-between shrink-0 shadow-[0_1px_0_rgba(15,23,42,0.06)]">
        <Link
          to="/"
          className="font-bold text-lg text-slate-900 flex items-center gap-2"
        >
          <div className="bg-indigo-600 p-1.5 rounded-lg text-white">
            <Box className="w-4 h-4" />
          </div>
          <span>Особистий кабінет</span>
        </Link>
        <div className="flex items-center gap-4 text-sm text-slate-500">
          {user && <span>{user.name}</span>}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex items-center gap-1.5 hover:text-slate-900 transition"
          >
            <LogOut className="w-4 h-4" /> Вийти
          </button>
        </div>
      </header>

      {/* Контент */}
      <main className="max-w-7xl mx-auto w-full px-8 py-10 flex-1">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Мої проєкти</h1>
            <p className="text-slate-500 text-sm mt-1">
              Керуйте своїми плануваннями та кошторисами
            </p>
          </div>
          <button
            onClick={handleCreateNew}
            disabled={creating}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-xl flex items-center gap-2 shadow-sm shadow-indigo-600/20 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Створити новий проєкт
          </button>
        </div>

        {/* Список проєктів (Grid) */}
        {error && (
          <p
            role="alert"
            className="mb-6 px-4 py-3 rounded-xl bg-rose-50 text-rose-700 text-sm"
          >
            {error}
          </p>
        )}
        {projects === null ? (
          !error && <p className="text-slate-500 text-sm">Завантаження…</p>
        ) : projects.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
            <Box className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 text-sm">
              У вас поки немає збережених проєктів
            </p>
            <button
              onClick={handleCreateNew}
              className="mt-4 px-4 py-2 bg-indigo-600 text-xs font-medium text-white rounded-lg hover:bg-indigo-500 transition cursor-pointer"
            >
              Створити перший проєкт
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {projects.map((project) => (
              <div
                key={project.id}
                className="bg-white rounded-2xl p-5 flex flex-col justify-between transition group shadow-[0_1px_3px_rgba(15,23,42,0.08)] hover:shadow-md"
              >
                <div>
                  <div className="w-full h-36 bg-[#F6F7F9] rounded-xl mb-4 flex items-center justify-center text-slate-300 group-hover:text-indigo-400 transition">
                    <Box className="w-12 h-12" />
                  </div>
                  <h3 className="font-semibold text-lg text-slate-800 group-hover:text-indigo-600 transition">
                    {project.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Площа: {num(project.room_length * project.room_width)} м²
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-4 mt-6 text-xs text-slate-400">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {new Date(project.updated_at).toLocaleDateString("uk-UA")}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleDeleteProject(project)}
                      className="p-1.5 bg-[#F1F2F5] hover:bg-rose-50 text-slate-400 hover:text-rose-500 rounded-lg transition cursor-pointer"
                      title="Видалити проєкт"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => navigate(`/projects/${project.id}`)}
                      className="px-3 py-1.5 bg-[#F1F2F5] hover:bg-indigo-600 text-slate-700 hover:text-white rounded-lg transition cursor-pointer font-medium"
                    >
                      Відкрити
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
