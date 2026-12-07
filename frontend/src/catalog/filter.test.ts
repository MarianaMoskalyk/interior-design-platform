import { describe, expect, it } from "vitest";
import { MATERIALS, OBJECTS, OPENINGS } from "../editor/catalogData";
import { filterItems, filterMaterials } from "./filter";

const all = [...OBJECTS, ...OPENINGS];
const names = (list: { name: string }[]) => list.map((x) => x.name);

describe("фільтр каталогу", () => {
  it("без умов показує все", () => {
    expect(filterItems(all, " ", "all")).toHaveLength(all.length);
    expect(filterMaterials(MATERIALS, "", "all")).toHaveLength(MATERIALS.length);
  });

  it("шукає без урахування регістру", () => {
    expect(names(filterItems(all, " ДИВ", "all"))).toEqual(["Диван"]);
    expect(names(filterMaterials(MATERIALS, "фарба", "ceiling"))).toEqual([
      "Фарба для стелі",
    ]);
  });

  it("розділяє меблі, декор, двері та вікна", () => {
    expect(names(filterItems(all, "", "door"))).toEqual([
      "Двері одинарні",
      "Двері подвійні",
    ]);
    expect(filterItems(all, "", "window")).toHaveLength(2);
    expect(names(filterItems(all, "", "decor"))).toEqual([
      "Торшер",
      "Люстра",
      "Бра",
      "Рослина",
      "Килим",
      "Картина",
      "Штори",
      "Розетка",
      "Розетка подвійна",
      "Вимикач",
    ]);
    expect(filterItems(all, "диван", "beds")).toEqual([]);
  });
});
