import { afterEach, describe, expect, it } from "vitest";
import { MATERIALS, OBJECTS } from "../editor/catalogData";
import { catalog, modelOf } from "../store/catalog";
import {
  itemToForm,
  materialToForm,
  newItem,
  newMaterial,
  parseItemForm,
  parseMaterialForm,
} from "./forms";

describe("форма об'єкта", () => {
  const ok = {
    ...newItem(),
    name: " Пуф ",
    width: "40,5",
    depth: "40",
    height: "45",
  };

  it("перетворює текст на числа", () => {
    expect(parseItemForm({ ...ok, model: "sofa" }).body).toEqual({
      name: "Пуф",
      category: "furniture",
      width: 40.5,
      depth: 40,
      height: 45,
      model_url: "procedural://sofa",
      icon_url: null,
    });
  });

  it("двері не мають моделі й не бувають вужчі за 30 см", () => {
    const door = { ...ok, category: "door" as const, model: "sofa" };
    expect(parseItemForm(door).body).toMatchObject({ model_url: null });
    expect(parseItemForm({ ...door, width: "20" }).errors).toHaveProperty(
      "width",
    );
  });

  it("арка зберігає форму, меблі — завантажену модель і фото", () => {
    const arch = { ...ok, category: "opening" as const, width: "100", model: "arch-round" };
    expect(parseItemForm(arch).body).toMatchObject({ model_url: "procedural://arch-round" });
    const upload = "model://12345678-1234-1234-1234-123456789abc";
    const photo = "data:image/webp;base64,AAAA";
    expect(parseItemForm({ ...ok, model: "sofa", upload, photo }).body).toMatchObject({
      model_url: upload,
      icon_url: photo,
    });
    const item = { ...OBJECTS[0], model_url: upload, icon_url: photo };
    expect(itemToForm(item)).toMatchObject({ upload, photo, model: "" });
  });

  it.each([
    ["name", { name: " " }],
    ["width", { width: "" }],
    ["depth", { depth: "0" }],
    ["height", { height: "1001" }],
    ["width", { width: "-5" }],
  ])("помилка в полі %s", (field, bad) => {
    const { errors } = parseItemForm({ ...ok, ...bad });
    expect(Object.keys(errors ?? {})).toEqual([field]);
  });

  it("наявний об'єкт не змінюється після відкриття форми", () => {
    const item = { ...OBJECTS[0], model_url: "procedural://sofa" };
    expect(parseItemForm(itemToForm(item)).body).toMatchObject({
      width: item.width,
      model_url: item.model_url,
    });
  });
});

describe("форма матеріалу", () => {
  it.each(MATERIALS.map((m) => [m.name, m] as const))("%s без змін", (_n, m) => {
    expect(parseMaterialForm(materialToForm(m)).body).toMatchObject({
      name: m.name,
      coverage_per_unit: m.coverage_per_unit,
      price_per_unit: m.price_per_unit,
    });
  });

  it.each([
    ["coverage", { unit: "roll" as const, coverage: "0" }],
    ["price", { price: "багато" }],
    ["price", { price: "1,999" }],
  ])("помилка в полі %s", (field, bad) => {
    const { errors } = parseMaterialForm({ ...newMaterial(), name: "x", ...bad });
    expect(Object.keys(errors ?? {})).toEqual([field]);
  });
});

describe("modelOf", () => {
  afterEach(() => {
    catalog.objects = OBJECTS;
  });
  it("бере модель із каталогу", () => {
    catalog.objects = [
      { ...OBJECTS[0], id: "a", model_url: "procedural://chair" },
      { ...OBJECTS[0], id: "b", model_url: null },
    ];
    expect(modelOf("a")).toBe("chair");
    expect(modelOf("b")).toBe("");
    expect(modelOf("rug")).toBe("rug"); // видалений із каталогу
  });
});
