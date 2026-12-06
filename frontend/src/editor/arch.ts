// Форма верху отвору: кругла чи стрілчаста арка, портал або прямий отвір.
// Розміри в сантиметрах; модуль без React і Three.js.

export type ArchShape = "round" | "pointed" | "portal" | "flat";

/** Моделі каталогу, що мають арку. */
const ARCHES: Record<string, ArchShape> = {
  "arch-round": "round",
  "arch-pointed": "pointed",
  "arch-portal": "portal",
};

export const archShapeOf = (model: string): ArchShape => ARCHES[model] ?? "flat";

/** Чи вигнутий верх: тоді стіна над отвором і обрамлення — по кривій. */
export const isCurved = (shape: ArchShape) =>
  shape === "round" || shape === "pointed";

/**
 * Висота склепіння над точкою, де арка починає вигинатися, см.
 * Кругла — півколо, якщо отвір досить високий; стрілчаста — вища за
 * півколо. Склепіння не займає більше половини висоти отвору.
 */
export function archRise(shape: ArchShape, width: number, height: number) {
  const half = width / 2;
  if (shape === "round") return Math.min(half, height * 0.5);
  if (shape === "pointed") return Math.min(half * 1.5, height * 0.5);
  return 0;
}

/**
 * Верх отвору над його низом у точці x (від центру), см.
 * Кругла: дуга кола через краї й вершину. Стрілчаста: дві дуги,
 * центри яких лежать на лінії початку вигину.
 */
export function archTop(shape: ArchShape, width: number, height: number) {
  const a = width / 2;
  const rise = archRise(shape, width, height);
  const spring = height - rise;
  if (rise <= 0) return () => height;
  if (shape === "pointed" && rise > a) {
    // Центр правої дуги — ліворуч від середини, і навпаки.
    const c = (rise * rise - a * a) / (2 * a);
    const r = a + c;
    return (x: number) => {
      const d = Math.abs(x) + c;
      return spring + Math.sqrt(Math.max(0, r * r - d * d));
    };
  }
  // Дуга кола через (±a, spring) і (0, height).
  const r = (a * a + rise * rise) / (2 * rise);
  const cy = height - r;
  return (x: number) => cy + Math.sqrt(Math.max(0, r * r - x * x));
}

/** Точки верху зліва направо: для стіни над аркою й обрамлення. */
export function archProfile(
  shape: ArchShape,
  width: number,
  height: number,
  steps = 24,
): { x: number; y: number }[] {
  const top = archTop(shape, width, height);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const x = -width / 2 + (width * i) / steps;
    return { x, y: top(x) };
  });
}

/** Площа отвору, см²: прямокутна частина й склепіння. */
export function archArea(shape: ArchShape, width: number, height: number) {
  if (!isCurved(shape)) return width * height;
  // Формула Сімпсона: 64 відрізки дають похибку менше 0,1 %.
  const top = archTop(shape, width, height);
  const n = 64;
  const step = width / n;
  let sum = top(-width / 2) + top(width / 2);
  for (let i = 1; i < n; i++)
    sum += (i % 2 ? 4 : 2) * top(-width / 2 + i * step);
  return (sum * step) / 3;
}
