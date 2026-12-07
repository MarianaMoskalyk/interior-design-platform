// Підкладка: фото чи PDF плану квартири під кресленням. По ній обводять стіни.
// Розміри й координати — у сантиметрах плану.
import type { Point } from "./polygon";

export interface Underlay {
  /** Поверх, під яким лежить підкладка. */
  floor: string;
  /** Зображення як data:-адреса JPEG. */
  src: string;
  /** Лівий верхній кут. */
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

/** Найдовша сторона зображення після стиснення, px. */
export const MAX_SIDE = 2000;
/** Межа розміру data:-адреси, символів (≈1 МБ файлу). */
export const MAX_SRC = 1_400_000;
export const OPACITY = { min: 0.1, max: 1 };
/** Ширина нової підкладки, доки масштаб не задано: типова квартира. */
const START_WIDTH = 1200;

/** Нова підкладка по центру плану, ширина — START_WIDTH. */
export function placeUnderlay(
  floor: string,
  src: string,
  pixels: { width: number; height: number },
  center: Point,
): Underlay {
  const width = START_WIDTH;
  const height = (START_WIDTH * pixels.height) / pixels.width;
  return { floor, src, x: center.x - width / 2, y: center.y - height / 2, width, height, opacity: 0.5 };
}

/**
 * Масштаб за двома точками: відрізок a–b на підкладці насправді має
 * довжину `cm`. Розтягуємо підкладку навколо точки a, тож вона не з'їжджає.
 */
export function calibrate(u: Underlay, a: Point, b: Point, cm: number): Underlay {
  const drawn = Math.hypot(b.x - a.x, b.y - a.y);
  if (drawn < 1 || !(cm > 0)) return u;
  const k = cm / drawn;
  return {
    ...u,
    x: a.x + (u.x - a.x) * k,
    y: a.y + (u.y - a.y) * k,
    width: u.width * k,
    height: u.height * k,
  };
}

/** Зображення у JPEG, щонайбільше MAX_SIDE px по довшій стороні. */
function toJpeg(source: CanvasImageSource, width: number, height: number) {
  const k = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const ctx = canvas.getContext("2d")!;
  // Прозорий PNG на білому, а не на чорному.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.8, 0.65, 0.5]) {
    const src = canvas.toDataURL("image/jpeg", quality);
    if (src.length <= MAX_SRC) return { src, width: canvas.width, height: canvas.height };
  }
  throw new Error("Зображення завелике навіть після стиснення");
}

async function fromPdf(file: File) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const page = await pdf.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: MAX_SIDE / Math.max(base.width, base.height) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return toJpeg(canvas, canvas.width, canvas.height);
}

async function fromImage(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    return toJpeg(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

/** Файл плану → стиснене зображення. PDF — перша сторінка. */
export function readPlanFile(file: File) {
  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"))
    return fromPdf(file);
  if (file.type.startsWith("image/")) return fromImage(file);
  return Promise.reject(new Error("Потрібне зображення (JPG, PNG) або PDF"));
}
