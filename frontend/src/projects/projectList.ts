import { parseProject } from "../api/projectData";
import type { ProjectDto, SavedScene } from "../api/projectData";
import { estimateScene } from "../editor/useEstimate";
import { parseShopping } from "../estimate/shopping";
import type { Shopping } from "../estimate/shopping";
import { parseProgress } from "../stages/stages";
import { parsePricing } from "../calc/labor";
import type { Pricing } from "../calc/labor";
import type { StageProgress } from "../stages/stages";

export interface ProjectCard {
  id: string;
  name: string;
  updatedAt: number;
  /** Змінюється разом із проєктом: ключ для кешу зображень. */
  version: string;
  /** null — дані пошкоджено. */
  scene: SavedScene | null;
  /** null — вартість не визначено. */
  cost: number | null;
  shopping: Shopping;
  stages: StageProgress;
  pricing: Pricing;
}

export type SortKey = "date" | "name" | "cost";
export const SORTS: { value: SortKey; label: string }[] = [
  { value: "date", label: "За датою зміни" },
  { value: "name", label: "За назвою" },
  { value: "cost", label: "За вартістю" },
];
export const RECENT_DAYS = 7;

export function toCard(dto: ProjectDto): ProjectCard {
  const scene = parseProject(dto);
  const estimate = scene && estimateScene(scene);
  const known =
    estimate &&
    !estimate.hasUnknownCost &&
    estimate.rooms.some((r) =>
      Object.values(r.estimate.surfaces).some((s) => s.cost !== null),
    );
  return {
    id: dto.id,
    name: dto.name,
    updatedAt: Date.parse(dto.updated_at),
    version: dto.updated_at,
    scene,
    cost: known ? estimate.total : null,
    shopping: parseShopping(dto.shopping),
    stages: parseProgress(dto.stages),
    pricing: parsePricing(dto.pricing),
  };
}

export function selectCards(
  cards: ProjectCard[],
  query: string,
  onlyRecent: boolean,
  sort: SortKey,
  now: number,
) {
  const q = query.trim().toLocaleLowerCase("uk");
  const since = now - RECENT_DAYS * 24 * 60 * 60 * 1000;
  const order: Record<SortKey, (a: ProjectCard, b: ProjectCard) => number> = {
    date: (a, b) => b.updatedAt - a.updatedAt,
    name: (a, b) => a.name.localeCompare(b.name, "uk"),
    cost: (a, b) => (b.cost ?? -1) - (a.cost ?? -1),
  };
  return cards
    .filter(
      (c) =>
        c.name.toLocaleLowerCase("uk").includes(q) &&
        (!onlyRecent || c.updatedAt >= since),
    )
    .sort(order[sort]);
}
