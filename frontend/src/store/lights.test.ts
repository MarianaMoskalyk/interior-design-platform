import { beforeEach, describe, expect, it } from "vitest";
import { OBJECTS } from "../editor/catalogData";
import { lampOf } from "../editor/furnitureModels";
import { setRoomHeight } from "../editor/roomEdit";
import { isCeilingItem, isWallItem } from "./catalog";
import { resetHistory } from "./history";
import { useRoomStore } from "./roomStore";

const initial = useRoomStore.getState();
const st = () => useRoomStore.getState();
const item = (id: string) => OBJECTS.find((o) => o.id === id)!;
const last = () => st().objects[st().objects.length - 1];

beforeEach(() => {
  useRoomStore.setState(initial, true);
  resetHistory();
});

describe("світильники", () => {
  it("люстра висить під стелею й рухається разом із нею", () => {
    st().addItem(item("ceiling-lamp"));
    expect(isCeilingItem(last().itemId)).toBe(true);
    expect(last().elevation).toBe(270 - 50);
    const id = last().id;
    st().editRooms((l) => setRoomHeight(l, st().activeRoomId, 3));
    expect(st().objects.find((o) => o.id === id)!.elevation).toBe(250);
    st().updateObject(id, { height: 80 });
    expect(st().objects.find((o) => o.id === id)!.elevation).toBe(220);
  });

  it("бра висить на стіні", () => {
    st().addItem(item("wall-lamp"));
    expect(isWallItem(last().itemId)).toBe(true);
    expect(last().elevation).toBeGreaterThan(0);
  });

  it("лампа знає, звідки світить, а меблі — ні", () => {
    expect(lampOf("floor-lamp", 0.4, 0.4, 1.6)?.bulb[1]).toBeCloseTo(1.376);
    expect(lampOf("ceiling-lamp", 0.6, 0.6, 0.5)).not.toBeNull();
    expect(lampOf("sofa", 1.8, 0.9, 0.8)).toBeNull();
  });
});
