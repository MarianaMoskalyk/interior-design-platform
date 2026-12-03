export const ROOM_MIN = 1;
export const ROOM_MAX = 20;

/** Повертає число в метрах або текст помилки. Приймає і кому, і крапку. */
export function parseRoomSize(
  text: string,
): { value: number; error: null } | { value: null; error: string } {
  const normalized = text.trim().replace(",", ".");
  if (!normalized) return { value: null, error: "Введіть значення" };
  if (!/^\d+(\.\d{1,2})?$/.test(normalized))
    return { value: null, error: "Число, до 2 знаків після коми" };
  const value = Number(normalized);
  if (value < ROOM_MIN || value > ROOM_MAX)
    return { value: null, error: `Від ${ROOM_MIN} до ${ROOM_MAX} м` };
  return { value, error: null };
}
