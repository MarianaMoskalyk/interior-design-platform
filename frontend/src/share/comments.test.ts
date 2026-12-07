import { describe, expect, it } from "vitest";
import { aboutLabel, openCount, sortComments } from "./comments";
import type { ProjectComment } from "./comments";

const c = (id: string, created_at: string, resolved = false): ProjectComment => ({
  id,
  author: "Іван",
  text: "x",
  room_id: null,
  resolved,
  created_at,
});

describe("коментарі", () => {
  it("підписує кімнату", () => {
    const rooms = [{ id: "k", name: "Кухня" }];
    expect(aboutLabel(null, rooms)).toBe("Увесь проєкт");
    expect(aboutLabel("k", rooms)).toBe("Кухня");
    expect(aboutLabel("gone", rooms)).toBe("Кімната, якої вже немає");
  });

  it("ставить невраховані першими й рахує їх", () => {
    const list = [
      c("a", "2026-12-07T10:00:00Z", true),
      c("b", "2026-12-07T12:00:00Z"),
      c("c", "2026-12-07T11:00:00Z"),
    ];
    expect(sortComments(list).map((x) => x.id)).toEqual(["c", "b", "a"]);
    expect(openCount(list)).toBe(2);
  });
});
