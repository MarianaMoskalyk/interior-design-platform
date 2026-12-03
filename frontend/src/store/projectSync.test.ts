import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toInput } from "../api/projectData";
import { MATERIALS, OBJECTS } from "../editor/catalogData";
import { catalog, parseTexture } from "./catalog";
import {
  closeProject,
  openLocal,
  openProject,
  saveProject,
  useSync,
} from "./projectSync";
import { useRoomStore } from "./roomStore";

const st = () => useRoomStore.getState();
const sync = () => useSync.getState();
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

let project: unknown;
let putStatus = 200;
let offline = false;
let catalogDown = false;
let puts: { name: string }[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  project = { id: "1", ...toInput(st()) };
  putStatus = 200;
  offline = false;
  catalogDown = false;
  puts = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (offline) throw new TypeError("network");
    if (url.includes("/catalog-items") || url.includes("/materials"))
      return catalogDown ? reply(500, {}) : reply(200, []);
    if (init.method === "PUT") {
      puts.push(JSON.parse(String(init.body)));
      return reply(putStatus, { message: "Відмова" });
    }
    return project ? reply(200, project) : reply(404, { message: "Немає" });
  });
});
afterEach(async () => {
  closeProject();
  await vi.advanceTimersByTimeAsync(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  catalog.objects = OBJECTS;
  catalog.materials = MATERIALS;
});

describe("збереження", () => {
  it("зберігає саме через деякий час після зміни", async () => {
    await openProject("1");
    expect(sync()).toMatchObject({ load: "ready", save: "saved" });
    st().setProjectName("Кухня");
    expect(sync().save).toBe("dirty");
    expect(puts).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1600);
    expect(puts.map((p) => p.name)).toEqual(["Кухня"]);
    expect(sync().save).toBe("saved");
  });

  it("повторює спробу, коли сервер знову працює", async () => {
    await openProject("1");
    st().setProjectName("А");
    offline = true;
    await vi.advanceTimersByTimeAsync(1600);
    expect(sync()).toMatchObject({
      save: "error",
      error: "Сервер недоступний",
    });
    offline = false;
    await vi.advanceTimersByTimeAsync(10_100);
    expect(sync().save).toBe("saved");
    expect(puts).toHaveLength(1);
  });

  it("показує причину відмови й не повторює її без кінця", async () => {
    await openProject("1");
    putStatus = 400;
    st().setProjectName("Б");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(puts).toHaveLength(1);
    expect(sync()).toMatchObject({ save: "error", error: "Відмова" });
  });

  it("після завершення сеансу не викидає з редактора й зберігає пізніше", async () => {
    await openProject("1");
    putStatus = 401;
    st().setProjectName("Сеанс");
    await vi.advanceTimersByTimeAsync(1600);
    expect(sync()).toMatchObject({ load: "ready", save: "error" });
    expect(sync().error).toContain("Сеанс завершено");
    putStatus = 200;
    await vi.advanceTimersByTimeAsync(10_100);
    expect(sync().save).toBe("saved");
  });

  it("не губить зміну, зроблену під час запиту", async () => {
    await openProject("1");
    st().setProjectName("В1");
    const first = saveProject();
    st().setProjectName("В2");
    await first;
    await vi.advanceTimersByTimeAsync(1600);
    expect(puts.map((p) => p.name)).toEqual(["В1", "В2"]);
    expect(sync().save).toBe("saved");
  });

  it("дозберігає під час закриття, навіть якщо запит триває", async () => {
    await openProject("1");
    st().setProjectName("Г1");
    const first = saveProject();
    st().setProjectName("Г2");
    closeProject();
    await first;
    await vi.advanceTimersByTimeAsync(0);
    expect(puts.map((p) => p.name)).toEqual(["Г1", "Г2"]);
  });
});

describe("відкриття", () => {
  it.each([
    ["missing", () => (project = null)],
    ["damaged", () => (project = { name: "x" })],
    ["offline", () => (offline = true)],
  ])("стан %s", async (status, prepare) => {
    prepare();
    await openProject("1");
    expect(sync().load).toBe(status);
    st().setProjectName("нічого не зберігати");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(puts).toHaveLength(0);
  });

  it("без каталогу редактор працює і показує повідомлення", async () => {
    catalogDown = true;
    await openProject("1");
    expect(sync().load).toBe("ready");
    expect(st().notice).toContain("Каталог недоступний");
    expect(catalog.objects).toBe(OBJECTS);
  });

  it("без сервера нічого не надсилає", async () => {
    openLocal();
    st().setProjectName("локально");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(sync().save).toBe("local");
    expect(puts).toHaveLength(0);
  });
});

it("parseTexture читає малюнок і кольори", () => {
  expect(parseTexture("procedural://tile?colors=a9adb3,d8d4cc")).toEqual({
    pattern: "tile",
    colors: ["#a9adb3", "#d8d4cc"],
  });
  expect(parseTexture(null)).toEqual({ pattern: "plain", colors: ["#cccccc"] });
});
