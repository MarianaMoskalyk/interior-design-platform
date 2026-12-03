import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { emptyProject } from "../api/projectData";
import type { ProjectDto } from "../api/projectData";

/** Створює порожній проєкт і відкриває його в редакторі. */
export function useCreateProject(onError: (e: unknown) => void) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const dto = await api<ProjectDto>("/projects", "POST", emptyProject());
      navigate(`/projects/${encodeURIComponent(dto.id)}`);
    } catch (e) {
      onError(e);
      setBusy(false);
    }
  };
  return { busy, create: () => void create() };
}
