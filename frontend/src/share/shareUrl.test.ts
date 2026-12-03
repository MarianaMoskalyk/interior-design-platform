import { expect, it } from "vitest";
import { isLocalHost, shareUrl } from "./shareUrl";

it("складає адресу перегляду", () => {
  expect(shareUrl("a-b_1", "https://site.test/app/")).toBe(
    "https://site.test/app/#/shared/a-b_1",
  );
});

it.each([
  ["localhost", true],
  ["127.0.0.1", true],
  ["[::1]", true],
  ["example.com", false],
  ["localhost.example.com", false],
])("%s — цей комп'ютер: %s", (host, expected) => {
  expect(isLocalHost(host)).toBe(expected);
});
