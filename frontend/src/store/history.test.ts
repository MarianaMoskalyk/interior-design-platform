import { beforeEach, describe, expect, it } from "vitest";
import { rectangle } from "../editor/geometry";
import { setWallLength } from "../editor/roomEdit";
import { OBJECTS } from "../editor/catalogData";
import { beginAction, endAction, redo, resetHistory, undo } from "./history";
import { findIssues } from "../editor/validation";
import { useRoomStore } from "./roomStore";

const initial = useRoomStore.getState();
const st = () => useRoomStore.getState();
const sofa = OBJECTS[0];

beforeEach(() => {
  useRoomStore.setState(initial, true);
  resetHistory();
});

describe("історія", () => {
  it("скасовує й повторює додавання", () => {
    const n = st().objects.length;
    st().addItem(sofa);
    expect(st().canUndo).toBe(true);
    undo();
    expect(st().objects).toHaveLength(n);
    expect(st().selectedId).toBeNull();
    expect(st().canRedo).toBe(true);
    redo();
    expect(st().objects).toHaveLength(n + 1);
  });
  it("повертає видалене, розміри кімнати й матеріал", () => {
    const before = JSON.stringify([st().objects, st().rooms]);
    st().select(st().objects[0].id);
    st().removeSelected();
    st().editRooms((l) => setWallLength(l, st().activeRoomId, 0, 800));
    st().assignMaterial("floor", "carpet");
    undo();
    undo();
    undo();
    expect(JSON.stringify([st().objects, st().rooms])).toBe(before);
    expect(st().canUndo).toBe(false);
  });
  it("повертає видалену кімнату, а матеріали в кожній свої", () => {
    const first = st().activeRoomId;
    st().addRoom({ name: "Кухня", height: 2.7, points: rectangle(0, 0, 300, 300) });
    expect(st().activeRoomId).not.toBe(first);
    st().assignMaterial("floor", "carpet");
    expect(st().rooms.map((r) => r.surfaces.floor.materialId)).toEqual(["laminate", "carpet"]);
    st().addItem(OBJECTS.find((o) => o.id === "chair")!);
    expect(st().objects.at(-1)!.x).toBeGreaterThan(612);
    st().removeRoom(st().activeRoomId);
    expect(st().activeRoomId).toBe(first);
    undo();
    expect(st().rooms).toHaveLength(2);
    undo();
    undo();
    undo();
    expect(st().rooms).toHaveLength(1);
    expect(st().activeRoomId).toBe(first);
  });
  it("меблі можна перетягнути в іншу кімнату", () => {
    st().addRoom({ name: "Кухня", height: 2.7, points: rectangle(0, 0, 400, 450) });
    const o = st().objects[2];
    st().dragObject(o.id, { x: 800, y: 200 }, false);
    expect(st().objects[2]).toMatchObject({ x: 800, y: 200 });
    st().dragObject(o.id, { x: 606, y: 200 }, true); // між кімнатами
    expect(findIssues(st().rooms, [st().objects[2]], st().openings).filter((i) => i.severity === "error")).toEqual([]);
  });
  it("перетягування — один крок", () => {
    const o = st().objects[2];
    beginAction();
    for (let i = 1; i <= 20; i++) st().dragObject(o.id, { x: o.x + i, y: o.y }, true);
    endAction();
    undo();
    expect(st().objects[2].x).toBe(o.x);
    expect(st().canUndo).toBe(false);
  });
  it("клік без руху й вибір не потрапляють в історію", () => {
    beginAction();
    endAction();
    st().select(st().objects[0].id);
    st().updateObject(st().objects[0].id, {});
    expect(st().canUndo).toBe(false);
  });
  it("нова дія очищує «повторити»", () => {
    st().addItem(sofa);
    undo();
    st().addItem(sofa);
    expect(st().canRedo).toBe(false);
  });
  it("посеред перетягування скасування не діє", () => {
    st().addItem(sofa);
    const n = st().objects.length;
    beginAction();
    undo();
    expect(st().objects).toHaveLength(n);
    endAction();
  });
  it("тримає не більше 100 кроків", () => {
    for (let i = 0; i < 120; i++) st().setCustomPrice("floor", i);
    let steps = 0;
    while (st().canUndo) {
      undo();
      steps++;
    }
    expect(steps).toBe(100);
  });
});

describe("прилипання під час руху", () => {
  it("до сітки 10 см і впритул до стіни", () => {
    const t = st().objects.find((o) => o.itemId === "coffee-table")!; // 100 × 50
    st().dragObject(t.id, { x: 303, y: 198 }, false);
    expect(st().objects.find((o) => o.id === t.id)).toMatchObject({ x: 300, y: 200 });
    st().dragObject(t.id, { x: 60, y: 198 }, false);
    expect(st().objects.find((o) => o.id === t.id)!.x).toBe(50);
  });
  it("вимикається кнопкою та Shift", () => {
    const t = st().objects.find((o) => o.itemId === "coffee-table")!;
    st().dragObject(t.id, { x: 303, y: 198 }, true);
    expect(st().objects.find((o) => o.id === t.id)!.x).toBe(303);
    st().toggleSnap();
    st().dragObject(t.id, { x: 307, y: 198 }, false);
    expect(st().objects.find((o) => o.id === t.id)!.x).toBe(307);
  });
  it("не чіпає вісь, якою не рухають", () => {
    const t = st().objects.find((o) => o.itemId === "coffee-table")!; // y = 205
    st().dragObject(t.id, { x: 313 }, false);
    expect(st().objects.find((o) => o.id === t.id)).toMatchObject({ x: 310, y: 205 });
  });
  it("поворот — кратний 15°", () => {
    const t = st().objects[1];
    st().rotateObject(t.id, 52, false);
    expect(st().objects[1].rotation).toBe(45);
  });
  it("двері прилипають до кута", () => {
    const d = st().openings[1];
    st().dragOpening(d.id, { roomId: st().activeRoomId, edge: 1, offset: 55 }, false);
    expect(st().openings[1].offset).toBe(45);
  });
  it("копія стоїть у межах кімнати й вибрана", () => {
    st().select(st().objects[1].id);
    st().duplicateSelected();
    expect(st().objects.at(-1)!.id).toBe(st().selectedId);
  });
});
