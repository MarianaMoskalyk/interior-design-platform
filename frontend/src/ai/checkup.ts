// Перевірка проєкту без AI: працює завжди, навіть коли AI не підключено.
import type { SavedScene } from "../api/projectData";
import { SURFACE_LABELS } from "../editor/catalogData";
import { ownerRoom, roomArea } from "../editor/geometry";
import { findIssues } from "../editor/validation";
import { contentOf } from "../store/floors";
import type { EstimateList } from "../estimate/estimateList";

export interface Finding {
  severity: "error" | "warning" | "ok";
  text: string;
}

export interface Summary {
  rooms: number;
  area: number;
  objects: number;
  doors: number;
  windows: number;
  /** Поверхонь із вибраним матеріалом і всього. */
  chosen: number;
  surfaces: number;
}

export function summarize(scene: SavedScene, e: EstimateList): Summary {
  return {
    rooms: scene.rooms.length,
    area:
      Math.round(scene.rooms.reduce((s, r) => s + roomArea(r), 0) * 100) / 100,
    objects: scene.objects.length,
    doors: scene.openings.filter((o) => o.kind === "door").length,
    windows: scene.openings.filter((o) => o.kind === "window").length,
    chosen: e.materials.filter((m) => m.material !== null).length,
    surfaces: e.materials.length,
  };
}

const MAX = 12;

/** Що варто виправити: спершу помилки, потім поради. */
export function checkProject(scene: SavedScene, e: EstimateList): Finding[] {
  // Кожен поверх перевіряємо окремо: меблі різних поверхів не заважають.
  const found: Finding[] = scene.floors.flatMap((f) => {
    const c = contentOf(scene, f.id);
    const prefix = scene.floors.length > 1 ? `${f.name}: ` : "";
    return findIssues(c.rooms, c.objects, c.openings).map((i) => ({
      severity: i.severity,
      text: prefix + i.message,
    }));
  });

  const many = scene.rooms.length > 1;
  const where = (room: string) => (many ? ` («${room}»)` : "");
  for (const m of e.materials) {
    const surface = SURFACE_LABELS[m.surface].toLowerCase();
    if (m.material === null)
      found.push({
        severity: "warning",
        text: `Не вибрано матеріал: ${surface}${where(m.room)}`,
      });
    else if (m.price === null)
      found.push({
        severity: "warning",
        text: `Немає ціни для «${m.material}»: ${surface}${where(m.room)}`,
      });
  }

  const sameFloor = (o: { floor?: string }) =>
    scene.rooms.filter((x) => x.floor === o.floor);
  const empty = scene.rooms.filter(
    (r) => !scene.objects.some((o) => ownerRoom(sameFloor(o), o).id === r.id),
  );
  if (empty.length && scene.objects.length)
    found.push({
      severity: "warning",
      text: `Без меблів: ${empty.map((r) => `«${r.name}»`).join(", ")}`,
    });
  if (!scene.objects.length)
    found.push({ severity: "warning", text: "У проєкті ще немає меблів" });
  if (!scene.openings.some((o) => o.kind === "window"))
    found.push({ severity: "warning", text: "У проєкті немає жодного вікна" });

  const order = { error: 0, warning: 1, ok: 2 };
  const sorted = found.sort((a, b) => order[a.severity] - order[b.severity]);
  if (!sorted.length)
    return [{ severity: "ok", text: "Помилок не знайдено, матеріали вибрано" }];
  if (sorted.length <= MAX) return sorted;
  return [
    ...sorted.slice(0, MAX - 1),
    { severity: "warning", text: `І ще ${sorted.length - MAX + 1} — див. редактор` },
  ];
}
