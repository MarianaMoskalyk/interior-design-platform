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
      findIssues(scene.dimensions, scene.objects, scene.openings),
    ).toEqual([]);
    for (const o of scene.objects)
      expect(objectFits(o, scene.dimensions)).toBe(true);
  },
);
