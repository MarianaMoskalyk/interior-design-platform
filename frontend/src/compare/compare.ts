// Порівняння двох варіантів проєкту: площа, вартість, матеріали, меблі.
import { ROOF_ID } from "../api/projectData";
import type { SavedScene } from "../api/projectData";
import { SURFACES } from "../calc/estimate";
import { SURFACE_LABELS } from "../editor/catalogData";
import { buildEstimate } from "../estimate/estimateList";
import { EMPTY_PROGRESS, stagesOf } from "../stages/stages";
import type { StageProgress } from "../stages/stages";

export type Better = "a" | "b" | null;

export interface MetricRow {
  label: string;
  a: number;
  b: number;
  unit: string;
  /** Що краще: менша вартість, коротший ремонт; null — не оцінюємо. */
  better: Better;
}

export interface TextRow {
  label: string;
  a: string;
  b: string;
  same: boolean;
}

export interface Comparison {
  metrics: MetricRow[];
  materials: TextRow[];
  /** Предмети, кількість яких різна: [назва, у A, у B]. */
  items: [string, number, number][];
}

const lower = (a: number, b: number): Better => (a === b ? null : a < b ? "a" : "b");

function summary(scene: SavedScene, progress: StageProgress) {
  const e = buildEstimate(scene);
  const days = stagesOf(scene, progress).reduce((n, s) => n + s.days, 0);
  const counts = new Map<string, number>();
  for (const i of [...e.items, ...e.openings]) counts.set(i.name, (counts.get(i.name) ?? 0) + i.count);
  // Матеріал кожної поверхні: «Ламінат», а якщо кімнати різні — усі через кому.
  const materials = new Map<string, Set<string>>();
  for (const m of e.materials) {
    const set = materials.get(m.surface) ?? new Set<string>();
    set.add(m.material ?? "не вибрано");
    materials.set(m.surface, set);
  }
  return {
    area: e.rooms.filter((r) => r.id !== ROOF_ID).reduce((n, r) => n + r.area, 0),
    rooms: scene.rooms.length,
    total: e.total,
    incomplete: e.hasMissing || e.hasUnknownCost,
    objects: scene.objects.length,
    openings: scene.openings.length,
    days,
    counts,
    materials,
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Тривалість ремонту — з етапів, які людина змінила, або з шаблону. */
export function compareProjects(
  a: SavedScene,
  b: SavedScene,
  pa: StageProgress = EMPTY_PROGRESS,
  pb: StageProgress = EMPTY_PROGRESS,
): Comparison {
  const x = summary(a, pa);
  const y = summary(b, pb);
  const metrics: MetricRow[] = [
    { label: "Площа підлоги", a: round(x.area), b: round(y.area), unit: "м²", better: null },
    { label: "Кімнат", a: x.rooms, b: y.rooms, unit: "", better: null },
    { label: "Матеріали", a: x.total, b: y.total, unit: "грн", better: lower(x.total, y.total) },
    { label: "Тривалість ремонту", a: x.days, b: y.days, unit: "дн.", better: lower(x.days, y.days) },
    { label: "Меблів і техніки", a: x.objects, b: y.objects, unit: "шт.", better: null },
    { label: "Дверей і вікон", a: x.openings, b: y.openings, unit: "шт.", better: null },
  ];
  const text = (set?: Set<string>) => (set ? [...set].join(", ") : "—");
  const materials = SURFACES.filter((s) => x.materials.has(s) || y.materials.has(s)).map((s) => {
    const ta = text(x.materials.get(s));
    const tb = text(y.materials.get(s));
    return { label: SURFACE_LABELS[s], a: ta, b: tb, same: ta === tb };
  });
  if (a.roof || b.roof) {
    const ta = text(x.materials.get("roof"));
    const tb = text(y.materials.get("roof"));
    materials.push({ label: SURFACE_LABELS.roof, a: ta, b: tb, same: ta === tb });
  }
  const names = [...new Set([...x.counts.keys(), ...y.counts.keys()])].sort((p, q) =>
    p.localeCompare(q, "uk"),
  );
  const items = names
    .map((n): [string, number, number] => [n, x.counts.get(n) ?? 0, y.counts.get(n) ?? 0])
    .filter(([, p, q]) => p !== q);
  return { metrics, materials, items };
}

const VARIANT = / \(варіант ([A-Z])\)$/;

/** Назва без позначки варіанта: за нею шукаємо інші варіанти. */
export const baseName = (name: string) => name.replace(VARIANT, "");

/** Назва нового варіанта: «Кухня» → «Кухня (варіант B)», далі C, D… */
export function variantName(name: string, taken: string[]) {
  const base = baseName(name);
  const used = new Set(taken);
  for (let code = 66; code <= 90; code++) {
    const suffix = ` (варіант ${String.fromCharCode(code)})`;
    const next = base.slice(0, 100 - suffix.length) + suffix;
    if (!used.has(next)) return next;
  }
  return base.slice(0, 90) + " (варіант)";
}
