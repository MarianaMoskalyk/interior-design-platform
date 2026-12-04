import { describe, expect, it } from "vitest";
import { emptyProject, parseProject, toInput } from "./projectData";
import { useRoomStore } from "../store/roomStore";

const json = (v: unknown) => JSON.parse(JSON.stringify(v));

describe("дані проєкту", () => {
  it("сцена не змінюється після збереження й відкриття", () => {
    const s = useRoomStore.getState();
    const back = parseProject(json(toInput(s)));
    expect(back).toEqual({
      projectName: s.projectName,
      rooms: s.rooms,
      objects: s.objects,
      openings: s.openings,
    });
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
