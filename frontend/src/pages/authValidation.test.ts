import { expect, it } from "vitest";
import { validateAuth, validatePasswordChange } from "./authValidation";

const ok = {
  name: "Оля",
  email: "a@b.ua",
  password: "12345678",
  repeat: "12345678",
};

it("приймає правильні дані", () => {
  expect(validateAuth(ok, true)).toEqual({});
  expect(validateAuth({ ...ok, name: "", repeat: "" }, false)).toEqual({});
});

it.each([
  ["name", { name: "  " }],
  ["email", { email: "a@b" }],
  ["password", { password: "1234567", repeat: "1234567" }],
  ["repeat", { repeat: "інший" }],
])("реєстрація: помилка в полі %s", (field, bad) => {
  expect(Object.keys(validateAuth({ ...ok, ...bad }, true))).toEqual([field]);
});

it("вхід не перевіряє довжину пароля", () => {
  expect(validateAuth({ ...ok, password: "1" }, false)).toEqual({});
  expect(validateAuth({ ...ok, password: "" }, false).password).toBeTruthy();
});

it.each([
  [[], {}],
  [["current"], { current: "" }],
  [["password"], { password: "мало", repeat: "мало" }],
  [["repeat"], { repeat: "інший" }],
])("зміна пароля: помилки %j", (fields, bad) => {
  const form = { current: "x", password: "12345678", repeat: "12345678" };
  expect(Object.keys(validatePasswordChange({ ...form, ...bad }))).toEqual(
    fields,
  );
});
