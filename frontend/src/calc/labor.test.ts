import { describe, expect, it } from "vitest";
import { parseProject } from "../api/projectData";
import { buildEstimate, toCsv } from "../estimate/estimateList";
import { TEMPLATES } from "../projects/templates";
import { laborCost, laborRate, parsePricing } from "./labor";

describe("робота майстрів", () => {
  it("ставка залежить від матеріалу, регіон множить", () => {
    expect(laborRate("floor", "tile")).toBe(650);
    expect(laborRate("floor", "planks")).toBe(200);
    expect(laborRate("floor", undefined)).toBe(250);
    expect(laborCost("floor", "tile", 10, 1, "dnipro")).toBe(6500);
    expect(laborCost("floor", "tile", 10, 1, "kyiv")).toBe(8450);
    expect(laborCost("floor", "tile", 10, 1, "town")).toBe(4875);
  });

  it("фарба: другий шар удвічі дешевший, шпаклівка — за кожен шар", () => {
    expect(laborCost("wall", "plain", 10, 2, "dnipro")).toBe(2100);
    expect(laborCost("wall", "wallpaper", 10, 2, "dnipro")).toBe(1700);
    expect(laborCost("putty", "plain", 10, 2, "dnipro")).toBe(3200);
  });

  it("кошторис додає роботу лише за увімкненим перемикачем", () => {
    const scene = parseProject(TEMPLATES.find((t) => t.id === "studio")!.build())!;
    const off = buildEstimate(scene);
    expect(off.labor).toBeNull();
    expect(off.grandTotal).toBe(off.total);
    const kyiv = buildEstimate(scene, { region: "kyiv", labor: true });
    const town = buildEstimate(scene, { region: "town", labor: true });
    expect(kyiv.labor!).toBeGreaterThan(town.labor!);
    expect(kyiv.total).toBe(off.total);
    expect(kyiv.grandTotal).toBe(Math.round((kyiv.total + kyiv.labor!) * 100) / 100);
    expect(kyiv.materials.every((m) => m.labor !== null)).toBe(true);
    expect(toCsv("Студія", kyiv)).toContain("Разом із роботою (Київ)");
    expect(toCsv("Студія", off)).not.toContain("Робота");
  });

  it("зіпсовані налаштування — типові", () => {
    expect(parsePricing({ region: "paris", labor: "так" })).toEqual({ region: "city", labor: false });
    expect(parsePricing({ region: "lviv", labor: true })).toEqual({ region: "lviv", labor: true });
  });
});
