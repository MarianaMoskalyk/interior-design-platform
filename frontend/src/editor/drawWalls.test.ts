import { beforeEach, describe, expect, it } from "vitest";
import { resetHistory, undo } from "../store/history";
import { useRoomStore } from "../store/roomStore";
import { closesDraft, draftOutline, nextRoomName, snapDrawPoint } from "./drawWalls";
import { rectangle } from "./geometry";
import { signedArea } from "./polygon";

const initial = useRoomStore.getState();
const st = () => useRoomStore.getState();

beforeEach(() => {
  useRoomStore.setState(initial, true);
  resetHistory();
});

const room = { points: rectangle(0, 0, 600, 450) };

describe("малювання стін", () => {
  it("кут прилипає до сітки й вирівнюється з попереднім", () => {
    expect(snapDrawPoint({ x: 1003, y: 207 }, [], [], 1)).toEqual({ x: 1000, y: 210 });
    // Майже рівна стіна стає рівною.
    expect(snapDrawPoint({ x: 1402, y: 1006 }, [{ x: 1000, y: 1000 }], [], 1)).toEqual({ x: 1400, y: 1000 });
    // Shift — без прилипання.
    expect(snapDrawPoint({ x: 1003.44, y: 207 }, [], [], 1, true)).toEqual({ x: 1003.4, y: 207 });
  });

  it("кут прилипає до першого кута й до місця поруч з іншою кімнатою", () => {
    const draft = [{ x: 1000, y: 1000 }, { x: 1400, y: 1000 }, { x: 1400, y: 1300 }];
    expect(snapDrawPoint({ x: 1005, y: 995 }, draft, [], 1)).toEqual({ x: 1000, y: 1000 });
    expect(closesDraft({ x: 1000, y: 1000 }, draft)).toBe(true);
    // Зовнішній кут стіни сусідньої кімнати: між кімнатами лишається 12 см.
    expect(snapDrawPoint({ x: 615, y: -8 }, [], [room], 1)).toEqual({ x: 612, y: -12 });
  });

  it("рівна стіна від попереднього кута важливіша за сусідній кут", () => {
    // Кут сусідньої кімнати (612, 462) поруч, але стіна від (620, 0) має лишитися прямою.
    expect(snapDrawPoint({ x: 618, y: 458 }, [{ x: 620, y: 0 }], [room], 1)).toEqual({ x: 620, y: 460 });
    // Якщо кут на тій самій прямій — прилипаємо до нього.
    expect(snapDrawPoint({ x: 610, y: 458 }, [{ x: 612, y: 0 }], [room], 1)).toEqual({ x: 612, y: 462 });
  });

  it("контур завжди в одному напрямку обходу, без повторів", () => {
    const ccw = draftOutline([
      { x: 0, y: 0 },
      { x: 0, y: 300 },
      { x: 0, y: 300 },
      { x: 400, y: 300 },
      { x: 400, y: 0 },
      { x: 0, y: 0 },
    ])!;
    expect(ccw).toHaveLength(4);
    expect(signedArea(ccw)).toBeGreaterThan(0);
    expect(draftOutline([{ x: 0, y: 0 }, { x: 100, y: 0 }])).toBeNull();
  });

  it("намальована кімната стає там, де її намалювали; Ctrl+Z її прибирає", () => {
    st().setTool("draw");
    for (const p of rectangle(612, 0, 400, 300)) st().drawPoint(p);
    expect(st().finishDraw()).toBe(true);
    const added = st().rooms.at(-1)!;
    expect(added.name).toBe("Кімната 2");
    expect(added.points).toEqual(rectangle(612, 0, 400, 300));
    expect(st().activeRoomId).toBe(added.id);
    expect(st().draft).toEqual([]);
    expect(st().tool).toBe("select");
    undo();
    expect(st().rooms).toHaveLength(1);
  });

  it("кімнату впритул до іншої не додає й лишає кути, щоб виправити", () => {
    st().setTool("draw");
    for (const p of rectangle(600, 0, 400, 300)) st().drawPoint(p);
    expect(st().finishDraw()).toBe(false);
    expect(st().notice).toMatch(/близько/);
    expect(st().draft).toHaveLength(4);
    st().undoPoint();
    expect(st().draft).toHaveLength(3);
    st().setTool("select");
    expect(st().draft).toEqual([]);
  });

  it("назва нової кімнати не повторює наявні", () => {
    expect(nextRoomName(["Вітальня", "Кімната 2"])).toBe("Кімната 3");
  });
});
