import { expect, it } from "vitest";
import { TEMPLATES } from "./templates";
import { selectCards, toCard } from "./projectList";
import type { ProjectCard } from "./projectList";

const DAY = 24 * 60 * 60 * 1000;
const card = (name: string, days: number, cost: number | null): ProjectCard => ({
  id: name,
  name,
  updatedAt: -days * DAY,
  version: "",
  scene: null,
  cost,
  shopping: { budget: null, entries: {} },
  stages: { start: null, done: [], list: null, weekend: "sun", crew: 2 },
  pricing: { region: "city", labor: false },
});
const cards = [
  card("Кухня", 1, null),
  card("Їдальня", 9, 500),
  card("Вітальня", 3, 900),
];
const names = (...args: [string, boolean, "date" | "name" | "cost"]) =>
  selectCards(cards, ...args, 0).map((c) => c.name);

it("сортує за датою, назвою й вартістю", () => {
  expect(names("", false, "date")).toEqual(["Кухня", "Вітальня", "Їдальня"]);
  expect(names("", false, "name")).toEqual(["Вітальня", "Їдальня", "Кухня"]);
  expect(names("", false, "cost")).toEqual(["Вітальня", "Їдальня", "Кухня"]);
});

it("шукає без урахування регістру й показує нещодавні", () => {
  expect(names(" ЇДА ", false, "date")).toEqual(["Їдальня"]);
  expect(names("", true, "date")).toEqual(["Кухня", "Вітальня"]);
});

it("рахує вартість, а для порожньої чи пошкодженої кімнати — ні", () => {
  const dto = (data: object) => ({
    id: "1",
    name: "x",
    updated_at: "2026-12-03T10:00:00Z",
    ...data,
  });
  const living = TEMPLATES.find((t) => t.id === "living")!;
  // Ті самі числа, що й у редакторі: 1860 + 855 + 11704 + плінтус 1665.
  expect(toCard(dto(living.build())).cost).toBe(22075);
  expect(toCard(dto(TEMPLATES[0].build())).cost).toBeNull();
  expect(toCard(dto({}))).toMatchObject({ scene: null, cost: null });
});
