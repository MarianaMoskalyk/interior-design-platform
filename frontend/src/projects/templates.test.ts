import { expect, it } from "vitest";
import { parseProject } from "../api/projectData";
import { objectFits } from "../editor/geometry";
import { findIssues } from "../editor/validation";
import { TEMPLATES } from "./templates";

it.each(TEMPLATES.map((t) => [t.title, t] as const))(
  "шаблон «%s» відкривається без помилок планування",
  (_title, template) => {
    const scene = parseProject(JSON.parse(JSON.stringify(template.build())))!;
    expect(scene).not.toBeNull();
    expect(
      findIssues(scene.rooms, scene.objects, scene.openings),
    ).toEqual([]);
    for (const o of scene.objects)
      expect(scene.rooms.some((r) => objectFits(o, r))).toBe(true);
  },
);
