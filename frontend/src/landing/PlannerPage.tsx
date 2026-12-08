import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { ApiError, api } from "../api/client";
import { emptyProject } from "../api/projectData";
import type { ProjectDto } from "../api/projectData";
import { TEMPLATES } from "../projects/templates";
import { noteAuthError } from "../store/auth";

/**
 * /planner: «Почати планування» — новий проєкт одразу в редакторі:
 * порожній або, з ?template=id, із шаблону.
 */
export default function PlannerPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const template = TEMPLATES.find((t) => t.id === params.get("template"));
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // У StrictMode ефект запускається двічі, а проєкт потрібен один.
    if (started.current) return;
    started.current = true;
    api<ProjectDto>("/projects", "POST", template ? template.build() : emptyProject()).then(
      (dto) => navigate(`/projects/${encodeURIComponent(dto.id)}`, { replace: true }),
      (e: unknown) => {
        noteAuthError(e);
        setError(e instanceof ApiError ? e.message : "Не вдалося створити проєкт");
      },
    );
  }, [navigate, template]);

  return (
    <main className="h-full grid place-items-center p-6 text-center">
      {error ? (
        <div>
          <p role="alert" className="mb-3 text-[15px] text-danger">{error}</p>
          <Link to="/dashboard" className="text-accent-strong underline">
            До моїх проєктів
          </Link>
        </div>
      ) : (
        <p role="status" className="flex items-center gap-3 text-[15px] text-ink-2">
          <LoaderCircle size={20} className="animate-spin text-accent motion-reduce:animate-none" />
          {template ? `Створюємо проєкт «${template.title}»…` : "Створюємо новий проєкт…"}
        </p>
      )}
    </main>
  );
}
