import { describe, expect, it } from "vitest";
import { emptyProject, parseProject, toInput } from "./projectData";
import { useRoomStore } from "../store/roomStore";
import { FIRST_FLOOR, mergeFloors } from "../store/floors";

const json = (v: unknown) => JSON.parse(JSON.stringify(v));

describe("дані проєкту", () => {
  it("сцена не змінюється після збереження й відкриття", () => {
    const s = useRoomStore.getState();
    const back = parseProject(json(toInput(s)));
    expect(back).toEqual({ projectName: s.projectName, roof: s.roof, underlays: s.underlays, ...mergeFloors(s) });
  });

  it("зберігає кілька поверхів, старі проєкти відкриває як один поверх", () => {
    const store = useRoomStore.getState();
    const before = store.rooms.length;
    store.addFloor();
    const s = useRoomStore.getState();
    expect(s.floors).toHaveLength(2);
    expect(s.rooms).toHaveLength(before);
    const back = parseProject(json(toInput(s)))!;
    expect(back.floors).toEqual(s.floors);
    expect(back.rooms).toHaveLength(before * 2);
    expect(back).toEqual({ projectName: s.projectName, roof: s.roof, underlays: s.underlays, ...mergeFloors(s) });
    // Невідомий поверх — дані пошкоджено.
    const broken = json(toInput(s));
    broken.scene_data.rooms[0].floor = "nope";
    expect(parseProject(broken)).toBeNull();
    // Старий проєкт без поверхів.
    const old = json(emptyProject());
    delete old.scene_data.floors;
    expect(parseProject(old)!.floors).toEqual([FIRST_FLOOR]);
    useRoomStore.getState().removeFloor(s.activeFloorId);
    expect(useRoomStore.getState().floors).toEqual([FIRST_FLOOR]);
  });

  it("зберігає шари, ділянки й новий ремонт, а старі проєкти відкриває як раніше", () => {
    const s = useRoomStore.getState();
    const room = s.rooms[0];
    const rooms = [
      {
        ...room,
        renovation: "new" as const,
        surfaces: {
          ...room.surfaces,
          wall: { ...room.surfaces.wall, coats: 3, walls: [0, 2] },
          ceiling: { ...room.surfaces.ceiling, area: 4.5 },
        },
      },
    ];
    const input = toInput({ ...s, rooms });
    expect(input.scene_data.rooms[0].work).toEqual({
      renovation: "new",
      surfaces: { wall: { coats: 3, walls: [0, 2] }, ceiling: { area: 4.5 } },
    });
    expect(parseProject(json(input))!.rooms).toEqual(rooms);
    // Без обсягу робіт: усе як до появи шарів.
    const plain = toInput(s);
    expect(plain.scene_data.rooms[0].work).toBeUndefined();
    const back = parseProject(json(plain))!.rooms[0];
    expect(back.renovation).toBe("refresh");
    expect(back.surfaces.wall).toMatchObject({ coats: 1, walls: null, area: null });
    expect(back.surfaces.putty.coats).toBe(2);
  });

  it.each([
    ["забагато шарів", { surfaces: { wall: { coats: 5 } } }],
    ["дробові шари", { surfaces: { wall: { coats: 1.5 } } }],
    ["від'ємна площа", { surfaces: { floor: { area: -1 } } }],
    ["стіни не списком", { surfaces: { wall: { walls: 1 } } }],
  ])("не відкриває проєкт: %s", (_, work) => {
    const input = toInput(useRoomStore.getState()) as any;
    input.scene_data.rooms[0].work = work;
    expect(parseProject(json(input))).toBeNull();
  });

  it("новий порожній проєкт відкривається", () => {
    expect(parseProject(json(emptyProject()))).not.toBeNull();
  });

  it.each<[string, (p: any) => void]>([
    ["немає сцени", (p) => delete p.scene_data],
    ["сцена текстом", (p) => (p.scene_data = "x")],
    ["невідома версія", (p) => (p.scene_data.version = 9)],
    ["немає об'єктів", (p) => delete p.scene_data.objects],
    ["координата не число", (p) => (p.scene_data.objects[0].x = null)],
    ["нульова ширина", (p) => (p.scene_data.objects[0].width = 0)],
    ["невідома стіна", (p) => (p.scene_data.openings[0].edge = 4)],
    ["повтор id", (p) => p.scene_data.objects.push(p.scene_data.objects[0])],
    ["немає кольору", (p) => delete p.scene_data.rooms[0].colors.wall],
    ["завелика кімната", (p) => (p.scene_data.rooms[0].points[1].x = 20000)],
    ["немає кімнат", (p) => (p.scene_data.rooms = [])],
    ["матеріал невідомої кімнати", (p) => (p.materials[0].room_id = "x")],
    ["повтор кімнати", (p) => p.scene_data.rooms.push(p.scene_data.rooms[0])],
    ["немає матеріалів", (p) => delete p.materials],
  ])("розпізнає пошкодження: %s", (_name, change) => {
    const p = json(toInput(useRoomStore.getState()));
    change(p);
    expect(parseProject(p)).toBeNull();
  });
});

describe("дах", () => {
  it("зберігає дах із покрівлею й рахує її в кошторисі", async () => {
    const { buildEstimate } = await import("../estimate/estimateList");
    const store = useRoomStore.getState();
    store.setRoof({ kind: "gable", pitch: 30 });
    useRoomStore.getState().setRoofMaterial("roof-metal");
    const s = useRoomStore.getState();
    expect(s.showRoof).toBe(true);
    const input = json(toInput(s));
    expect(input.scene_data.roof).toEqual({
      kind: "gable",
      pitch: 30,
      overhang: 40,
      color: "#7a2e2a",
    });
    const back = parseProject(input)!;
    expect(back.roof).toEqual(s.roof);
    const e = buildEstimate(back);
    const row = e.materials.find((m) => m.surface === "roof")!;
    expect(row).toMatchObject({ room: "Дах", material: "Металочерепиця", unit: "м²" });
    expect(row.cost).toBe(row.quantity! * 390);
    expect(e.rooms.at(-1)!.name).toBe("Дах");
    // Покрівля без даху — дані пошкоджено.
    delete input.scene_data.roof;
    expect(parseProject(input)).toBeNull();
    useRoomStore.getState().setRoof(null);
    expect(useRoomStore.getState().roof).toBeNull();
  });
});
