import { roomArea } from "./geometry";
import type { Point } from "./geometry";

const fmt2 = new Intl.NumberFormat("uk-UA", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const fmt = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 });

export const num2 = (n: number) => fmt2.format(n);
export const num = (n: number) => fmt.format(n);
export const uah = (n: number) => `${fmt.format(n)} грн`;
/** Короткий опис кімнат для заголовків. */
export const roomsText = (rooms: { points: Point[]; height: number }[]) => {
  const area = num2(rooms.reduce((sum, r) => sum + roomArea(r), 0));
  return rooms.length === 1
    ? `площа ${area} м², висота ${num(rooms[0].height)} м`
    : `кімнат: ${rooms.length}, загальна площа ${area} м²`;
};
export const uah2 = (n: number) => `${fmt2.format(n)} грн`;
