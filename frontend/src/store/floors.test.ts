import { beforeEach, describe, expect, it } from "vitest";
import { OBJECTS } from "../editor/catalogData";
import { holesIn } from "../editor/geometry";
import { FIRST_FLOOR, MAX_FLOORS, floorBases, mergeFloors } from "./floors";
import { redo, resetHistory, undo } from "./history";
import { useRoomStore } from "./roomStore";

const initial = useRoomStore.getState();
const st = () => useRoomStore.getState();

beforeEach(() => {
  useRoomStore.setState(initial, true);
  resetHistory();
});

describe("поверхи", () => {
  it("новий поверх повторює обриси кімнат, але без меблів і прорізів", () => {
    const below = st().rooms;
    st().addFloor();
    expect(st().floors.map((f) => f.name)).toEqual(["Поверх 1", "Поверх 2"]);
    expect(st().activeFloorId).not.toBe(FIRST_FLOOR.id);
    expect(st().rooms.map((r) => r.points)).toEqual(below.map((r) => r.points));
    expect(st().rooms[0].id).not.toBe(below[0].id);
    expect(st().objects).toEqual([]);
    expect(st().openings).toEqual([]);
    expect(st().activeRoomId).toBe(st().rooms[0].id);
  });

  it("перемикання зберігає вміст кожного поверху", () => {
    const sofa = OBJECTS.find((o) => o.id === "sofa")!;
    st().addFloor();
    st().addItem(sofa);
    const upper = st().objects;
    st().setActiveFloor(FIRST_FLOOR.id);
    expect(st().objects).toBe(initial.objects);
    st().setActiveFloor(st().floors[1].id);
    expect(st().objects).toBe(upper);
    // Увесь будинок: меблі обох поверхів, кожна зі своїм поверхом.
    const all = mergeFloors(st());
    expect(all.objects).toHaveLength(initial.objects.length + 1);
    expect(all.objects.at(-1)!.floor).toBe(st().floors[1].id);
  });

  it("не більше шести поверхів, останній не видаляється", () => {
    for (let i = 0; i < MAX_FLOORS + 2; i++) st().addFloor();
    expect(st().floors).toHaveLength(MAX_FLOORS);
    expect(st().notice).toMatch(/не більше/);
    for (const f of [...st().floors]) st().removeFloor(f.id);
    expect(st().floors).toHaveLength(1);
    expect(st().notice).toMatch(/Останній/);
    expect(st().rooms.length).toBeGreaterThan(0);
  });

  it("видалення поточного поверху переходить на сусідній, Ctrl+Z повертає", () => {
    st().addFloor();
    const upper = st().activeFloorId;
    st().removeFloor(upper);
    expect(st().floors).toEqual([FIRST_FLOOR]);
    expect(st().activeFloorId).toBe(FIRST_FLOOR.id);
    expect(st().rooms).toBe(initial.rooms);
    undo();
    expect(st().floors).toHaveLength(2);
    undo();
    expect(st().floors).toHaveLength(2);
    expect(st().activeFloorId).toBe(upper);
    redo();
    redo();
    expect(st().floors).toEqual([FIRST_FLOOR]);
  });

  it("прорізи сусідньої кімнати іншого поверху не діравлять стіну", () => {
    st().addFloor();
    const upper = st().rooms[0];
    const holes = holesIn(upper, 0, initial.openings, [...initial.rooms, upper]);
    expect(holes).toEqual([]);
  });

  it("поверх стоїть на нижньому з перекриттям між ними", () => {
    const bases = floorBases(
      [FIRST_FLOOR, { id: "b", name: "2" }, { id: "c", name: "3" }],
      (id) => (id === "b" ? 3 : 2.7),
    );
    expect(bases).toEqual({ "floor-1": 0, b: 2.9, c: 6.1 }); // перекриття SLAB = 0,2 м
  });
});
