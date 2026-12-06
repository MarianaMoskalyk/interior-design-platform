import { describe, expect, it } from "vitest";
import { describeAction, matchesFilter } from "./UsersTab";
import type { AdminUser } from "./UsersTab";

const user = (patch: Partial<AdminUser> = {}): AdminUser => ({
  id: "1",
  name: "Іван",
  email: "ivan@example.com",
  role: "user",
  blocked: false,
  created_at: "2026-12-01T10:00:00.000Z",
  projects: 3,
  ...patch,
});

describe("керування користувачами", () => {
  it("фільтрує за роллю й блокуванням", () => {
    const admin = user({ role: "admin" });
    const blocked = user({ blocked: true });
    expect(matchesFilter(admin, "all")).toBe(true);
    expect(matchesFilter(admin, "admin")).toBe(true);
    expect(matchesFilter(user(), "admin")).toBe(false);
    expect(matchesFilter(blocked, "blocked")).toBe(true);
    expect(matchesFilter(user(), "blocked")).toBe(false);
  });

  it("пояснює наслідки перед дією", () => {
    expect(describeAction(user(), "delete").text).toContain("(3)");
    expect(describeAction(user(), "role").button).toBe("Зробити адміністратором");
    expect(describeAction(user({ role: "admin" }), "role").button).toBe("Забрати права");
    expect(describeAction(user(), "block").button).toBe("Заблокувати");
    expect(describeAction(user({ blocked: true }), "block").button).toBe("Розблокувати");
  });
});
