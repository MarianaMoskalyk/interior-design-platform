import { describe, expect, it } from "vitest";
import { rectangle } from "../editor/geometry";
import {
  bandArea,
  baseboardLength,
  chosenWallsArea,
  estimateRoom,
  estimateSurface,
  floorArea,
  materialQuantity,
  openingsArea,
  round2,
  wallsArea,
  rollOf,
  wallpaperStrips,
} from "./estimate";

const rect = (length: number, width: number, height: number) => ({
  points: rectangle(0, 0, length * 100, width * 100),
  height,
});
const room = rect(6, 4.5, 2.7);
const door = { width: 90, height: 210 }; // 1,89 м²
const window_ = { width: 180, height: 140 }; // 2,52 м²

describe("площі", () => {
  it("підлога: довжина × ширина", () => {
    expect(floorArea(room)).toBe(27);
  });
  it("прорізи додаються", () => {
    expect(openingsArea([door, window_])).toBe(4.41);
    expect(openingsArea([])).toBe(0);
  });
  it("стіни без прорізів: периметр × висота", () => {
    expect(wallsArea(room, [])).toBe(56.7);
  });
  it("стіни мінус двері та вікна", () => {
    expect(wallsArea(room, [door, window_])).toBe(52.29);
  });
  it("стіни не бувають від'ємними", () => {
    const tiny = rect(1, 1, 1);
    expect(wallsArea(tiny, [{ width: 1000, height: 1000 }])).toBe(0);
  });
  it("кімната довільної форми: кутова зі скошеною стіною", () => {
    const corners = [[0, 0], [600, 0], [600, 200], [300, 200], [0, 600]];
    const shape = { points: corners.map(([x, y]) => ({ x, y })), height: 2.5 };
    // 6 × 2 + 3 × 4 / 2 = 18 м²; периметр 6 + 2 + 3 + 5 + 6 = 22 м
    expect(floorArea(shape)).toBe(18);
    expect(wallsArea(shape, [])).toBe(55);
  });
  it.each([0, -1, NaN, Infinity])("відхиляє розмір %s", (bad) => {
    expect(() => floorArea(rect(bad, 4.5, 2.7))).toThrow(RangeError);
    expect(() => wallsArea({ ...room, height: bad }, [])).toThrow(RangeError);
  });
  it("відхиляє неправильний проріз", () => {
    expect(() => openingsArea([{ width: 0, height: 10 }])).toThrow(RangeError);
  });
});

describe("кількість", () => {
  it("округлює вгору", () => {
    expect(materialQuantity(27, 1)).toBe(30); // 29,7 → 30
    expect(materialQuantity(52.29, 10)).toBe(6); // 5,7519 → 6
  });
  it("не додає зайву одиницю через похибку дробів", () => {
    expect(materialQuantity(20, 2.2)).toBe(10); // рівно 10
    expect(materialQuantity(10, 1)).toBe(11); // рівно 11
    expect(materialQuantity(30, 3.3)).toBe(10); // рівно 10
  });
  it("нульова площа — нуль одиниць", () => {
    expect(materialQuantity(0, 5)).toBe(0);
  });
  it.each([0, -2, NaN])("відхиляє покриття %s", (coverage) => {
    expect(() => materialQuantity(10, coverage)).toThrow(RangeError);
  });
});

describe("вартість поверхні", () => {
  it("кількість × ціна", () => {
    expect(estimateSurface(27, { coverage: 1, price: 520 })).toEqual({
      included: true,
      coats: 1,
      area: 27,
      reserve: 2.7,
      areaWithReserve: 29.7,
      quantity: 30,
      cost: 15600,
    });
  });
  it("без ціни: кількість є, вартість не визначено", () => {
    const s = estimateSurface(27, { coverage: 1, price: null });
    expect(s.quantity).toBe(30);
    expect(s.cost).toBeNull();
  });
  it("без матеріалу: лише площі", () => {
    const s = estimateSurface(27, null);
    expect(s.quantity).toBeNull();
    expect(s.cost).toBeNull();
    expect(s.areaWithReserve).toBe(29.7);
  });
  it("нульова ціна — нульова вартість", () => {
    expect(estimateSurface(27, { coverage: 1, price: 0 }).cost).toBe(0);
  });
  it("відхиляє від'ємну ціну", () => {
    expect(() => estimateSurface(27, { coverage: 1, price: -1 })).toThrow(
      RangeError,
    );
  });
});

describe("кошторис кімнати", () => {
  const materials = {
    floor: { coverage: 2.2, price: 836 },
    wall: { coverage: 10, price: 310 },
    ceiling: { coverage: 10, price: 285 },
    baseboard: null,
  };

  it("збігається з ручним розрахунком", () => {
    const e = estimateRoom(room, [door, window_], materials);
    // Підлога: 29,7 / 2,2 = 13,5 → 14 × 836 = 11 704
    expect(e.surfaces.floor).toMatchObject({ quantity: 14, cost: 11704 });
    // Стіни: 57,519 / 10 → 6 × 310 = 1 860
    expect(e.surfaces.wall).toMatchObject({
      area: 52.29,
      reserve: 5.23,
      areaWithReserve: 57.52,
      quantity: 6,
      cost: 1860,
    });
    // Стеля: 29,7 / 10 → 3 × 285 = 855
    expect(e.surfaces.ceiling).toMatchObject({ quantity: 3, cost: 855 });
    expect(e.openingsArea).toBe(4.41);
    expect(e.total).toBe(14419);
    expect(e.hasUnknownCost).toBe(false);
  });

  it("позначає неповний підсумок", () => {
    const e = estimateRoom(room, [], {
      ...materials,
      floor: { coverage: 1, price: null },
    });
    expect(e.hasUnknownCost).toBe(true);
    expect(e.total).toBe(3025); // стіни 7 × 310 + стеля 855
  });

  it("без матеріалів підсумок нульовий", () => {
    const e = estimateRoom(room, [], {
      floor: null,
      wall: null,
      ceiling: null,
      baseboard: null,
    });
    expect(e.total).toBe(0);
    expect(e.hasUnknownCost).toBe(false);
  });

  it("перерахунок з 200 прорізами значно швидший за 1 с", () => {
    const many = Array.from({ length: 200 }, () => ({ width: 30, height: 30 }));
    const start = performance.now();
    for (let i = 0; i < 100; i++) estimateRoom(room, many, materials);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe("плінтус", () => {
  const sillWindow = { ...window_, sill: 80 };
  const arch = { width: 160, height: 220 };

  it("периметр без дверей і отворів біля підлоги", () => {
    expect(baseboardLength(room, [])).toBe(21);
    // 21 − 0,9 (двері) − 1,6 (отвір); вікно вище плінтуса не заважає
    expect(baseboardLength(room, [door, sillWindow, arch])).toBe(18.5);
  });

  it("кількість планок і вартість", () => {
    const e = estimateRoom(room, [door, sillWindow], {
      floor: null,
      wall: null,
      ceiling: null,
      baseboard: { coverage: 2.5, price: 185 },
    });
    // 20,1 м × 1,1 = 22,11 м / 2,5 = 8,844 → 9 планок × 185 = 1 665
    expect(e.surfaces.baseboard).toMatchObject({
      area: 20.1,
      areaWithReserve: 22.11,
      quantity: 9,
      cost: 1665,
    });
    expect(e.total).toBe(1665);
  });

  it("отвір зменшує площу стін так само, як двері", () => {
    expect(wallsArea(room, [arch])).toBe(round2(56.7 - 3.52));
  });
});

describe("округлення до двох знаків", () => {
  it.each([
    [1.005, 1.01],
    [2.675, 2.68],
    [5.229, 5.23],
    [0, 0],
    [14419, 14419],
  ])("%s → %s", (input, expected) => {
    expect(round2(input)).toBe(expected);
  });
});

describe("шари, ділянки й новий ремонт", () => {
  const paint = { coverage: 10, price: 310 };
  const sideDoor = { ...door, edge: 2 };
  const work = (surfaces: object, renovation: "new" | "refresh" = "refresh") => ({
    renovation,
    surfaces,
  });

  it("кожен шар додає матеріал", () => {
    // 52,29 × 1,1 × 2 / 10 = 11,50 → 12
    expect(materialQuantity(52.29, 10, 2)).toBe(12);
    expect(materialQuantity(52.29, 10, 4)).toBe(24);
    expect(() => materialQuantity(10, 10, 0)).toThrow(RangeError);
    expect(() => materialQuantity(10, 10, 5)).toThrow(RangeError);
    expect(() => materialQuantity(10, 10, 1.5)).toThrow(RangeError);
  });

  it("вибрані стіни: лише їхня площа й прорізи в них", () => {
    // (6 + 6) × 2,7 − 1,89 (двері на стіні 3)
    expect(chosenWallsArea(room, [sideDoor], [0, 2])).toBe(30.51);
    expect(chosenWallsArea(room, [sideDoor], [0])).toBe(16.2);
    expect(chosenWallsArea(room, [sideDoor], [])).toBe(0);
    expect(chosenWallsArea(room, [], [0, 0, 9])).toBe(16.2); // повтори й зайві номери
  });

  it("одна стіна у два шари", () => {
    const e = estimateRoom(room, [sideDoor], { wall: paint }, work({
      wall: { coats: 2, walls: [0], area: null },
    }));
    // 16,2 × 1,1 × 2 / 10 = 3,56 → 4 л
    expect(e.surfaces.wall).toMatchObject({ area: 16.2, coats: 2, quantity: 4, cost: 1240 });
  });

  it("своя ділянка замість усієї поверхні", () => {
    const e = estimateRoom(room, [], { floor: { coverage: 1, price: 100 } }, work({
      floor: { coats: 1, walls: null, area: 5 },
    }));
    expect(e.surfaces.floor).toMatchObject({ area: 5, quantity: 6, cost: 600 });
    expect(() =>
      estimateRoom(room, [], {}, work({ wall: { coats: 1, walls: null, area: 0 } })),
    ).toThrow(RangeError);
  });

  it("новий ремонт додає ґрунтовку й шпаклівку на стіни й стелю", () => {
    const materials = {
      wall: paint,
      primer: { coverage: 10, price: 58 },
      putty: { coverage: 12, price: 330 },
    };
    const prep = { coats: 2, walls: null, area: null };
    const fresh = estimateRoom(room, [door, window_], materials, work(
      { primer: prep, putty: prep },
      "new",
    ));
    // 52,29 (стіни) + 27 (стеля) = 79,29 м² на шар
    // ґрунтовка: 79,29 × 1,1 × 2 / 10 = 17,44 → 18 л × 58 = 1 044
    expect(fresh.surfaces.primer).toMatchObject({ included: true, area: 79.29, quantity: 18, cost: 1044 });
    // шпаклівка: 79,29 × 1,1 × 2 / 12 = 14,54 → 15 мішків × 330 = 4 950
    expect(fresh.surfaces.putty).toMatchObject({ quantity: 15, cost: 4950 });
    expect(fresh.total).toBe(1860 + 1044 + 4950);

    const refresh = estimateRoom(room, [door, window_], materials, work({ primer: prep, putty: prep }));
    expect(refresh.surfaces.primer.included).toBe(false);
    expect(refresh.total).toBe(1860);
  });

  it("підготовка повторює вибрану ділянку стін", () => {
    const e = estimateRoom(room, [sideDoor], {}, work({
      wall: { coats: 1, walls: [0], area: null },
      ceiling: { coats: 1, walls: null, area: 4 },
    }, "new"));
    expect(e.surfaces.putty.area).toBe(20.2); // 16,2 + 4
  });
});

describe("плитка на стінах", () => {
  const room = { points: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }], height: 2.7 };
  const tile = { coverage: 1, price: 500 };
  const paint = { coverage: 10, price: 300 };

  it("рахує смугу на вибраних стінах без прорізів", () => {
    // Стіна 1 — 4 м, фартух 85–145 см: 4 × 0,6 = 2,4 м².
    expect(bandArea(room, [], [0], { from: 85, to: 145 })).toBeCloseTo(2.4);
    // Вікно 120 × 140 з низом на 90 см перекриває смугу на 55 см.
    const win = { width: 120, height: 140, sill: 90, edge: 0 };
    expect(bandArea(room, [win], [0], { from: 85, to: 145 })).toBeCloseTo(2.4 - 1.2 * 0.55);
    // Проріз на іншій стіні не заважає.
    expect(bandArea(room, [{ ...win, edge: 1 }], [0], { from: 85, to: 145 })).toBeCloseTo(2.4);
  });

  it("смуга не вища за стелю", () => {
    expect(bandArea(room, [], null, { from: 0, to: 500 })).toBeCloseTo(14 * 2.7);
  });

  it("плитка входить у кошторис і зменшує площу фарбування", () => {
    const work = { renovation: "refresh" as const, surfaces: { tile: { coats: 1, walls: [0], area: null, band: { from: 85, to: 145 } } } };
    const e = estimateRoom(room, [], { wall: paint, tile }, work);
    expect(e.surfaces.tile.area).toBeCloseTo(2.4);
    expect(e.surfaces.tile.quantity).toBe(3); // 2,4 × 1,1 = 2,64 → 3 м²
    expect(e.surfaces.wall.area).toBeCloseTo(14 * 2.7 - 2.4);
  });

  it("без матеріалу плитки нічого не змінюється", () => {
    const e = estimateRoom(room, [], { wall: paint });
    expect(e.surfaces.tile.included).toBe(false);
    expect(e.surfaces.wall.area).toBeCloseTo(14 * 2.7);
  });
});

describe("шпалери смугами", () => {
  // 4 × 3 м, висота 2,4 м; двері 90 см на першій стіні.
  const room = { points: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }], height: 2.4 };
  const door = { width: 90, height: 210, sill: 0, edge: 0 };
  const roll = rollOf(5.3);
  const all = [240, 240, 240, 240];

  it("рулон 0,53 × 10 м за покриттям, метровий — ширший", () => {
    expect(roll).toEqual({ width: 0.53, length: 10 });
    expect(rollOf(10.6)).toEqual({ width: 1.06, length: 10 });
  });

  it("рахує смуги без дверей і смуги в рулоні", () => {
    // 310/53 → 6, 300/53 → 6, 400/53 → 8, 300/53 → 6: 26 смуг по 250 см, 4 у рулоні.
    expect(wallpaperStrips(room, [door], all, roll)).toEqual({ count: 26, length: 250, perRoll: 4, rapport: 0 });
  });

  it("рапорт подовжує смугу й додає рулони", () => {
    // 250 см → 4 повтори по 64 = 256 см, у рулоні лише 3 смуги.
    expect(wallpaperStrips(room, [door], all, roll, 64)).toMatchObject({ length: 256, perRoll: 3 });
    const paper = { coverage: 5.3, price: 600, roll };
    const plain = estimateRoom(room, [door], { wall: paper });
    const pattern = estimateRoom(room, [door], { wall: paper }, {
      renovation: "refresh",
      surfaces: { wall: { coats: 1, walls: null, area: null, rapport: 64 } },
    });
    expect([plain.surfaces.wall.quantity, plain.surfaces.wall.cost]).toEqual([7, 4200]);
    expect(pattern.surfaces.wall.quantity).toBe(9);
    expect(pattern.surfaces.wall.strips?.rapport).toBe(64);
  });

  it("стіни під плиткою клеять лише вище смуги, невибрані — ні", () => {
    const paper = { coverage: 5.3, price: 600, roll };
    const e = estimateRoom(room, [door], { wall: paper, tile: { coverage: 1, price: 500 } }, {
      renovation: "refresh",
      surfaces: {
        wall: { coats: 1, walls: [0, 1], area: null },
        tile: { coats: 1, walls: [1], area: null, band: { from: 0, to: 150 } },
      },
    });
    // Стіна 1: 6 смуг; стіна 2 над плиткою: 6 смуг. Найвища смуга 250 см → 4 у рулоні.
    expect(e.surfaces.wall.strips).toMatchObject({ count: 12, perRoll: 4 });
    expect(e.surfaces.wall.quantity).toBe(3);
  });

  it("ділянка вручну й фарба лишаються за площею", () => {
    const paint = estimateRoom(room, [door], { wall: { coverage: 10, price: 300 } });
    expect(paint.surfaces.wall.strips).toBeUndefined();
    expect(() => wallpaperStrips(room, [], all, roll, 200)).toThrow(RangeError);
    expect(() => wallpaperStrips(room, [], all, { width: 0.53, length: 2 })).toThrow(/коротший/);
  });
});
