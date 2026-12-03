import * as THREE from "three";

// Процедурні текстури: не залежать від зовнішніх файлів.
export type Pattern =
  | "plain"
  | "planks"
  | "parquet"
  | "tile"
  | "carpet"
  | "wallpaper"
  | "concrete";

const SIZE = 256;

/** Розмір одного повтору текстури, м. */
const REPEAT_M: Record<Pattern, number> = {
  plain: 1,
  planks: 1.2,
  parquet: 1,
  tile: 0.6,
  carpet: 0.5,
  wallpaper: 0.6,
  concrete: 2,
};

// Завжди однакові «випадкові» числа, щоб текстура не мінялася.
function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function shade(color: string, amount: number) {
  const c = new THREE.Color(color);
  c.offsetHSL(0, 0, amount);
  return `#${c.getHexString()}`;
}

function draw(pattern: Pattern, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  const rnd = random(7);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, SIZE);

  if (pattern === "planks" || pattern === "parquet") {
    const rows = pattern === "planks" ? 6 : 10;
    const h = SIZE / rows;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (SIZE / 2);
      for (let i = 0; i < 2; i++) {
        const x = (shift + (i * SIZE) / 2) % SIZE;
        ctx.fillStyle = shade(color, (rnd() - 0.5) * 0.08);
        ctx.fillRect(x, r * h, SIZE / 2, h);
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.fillRect(x, r * h, 1.5, h);
      }
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.fillRect(0, r * h, SIZE, 1.5);
      ctx.fillStyle = "rgba(0,0,0,0.04)";
      for (let k = 0; k < 5; k++)
        ctx.fillRect(rnd() * SIZE, (r + rnd()) * h, 30 + rnd() * 70, 1);
    }
  } else if (pattern === "tile") {
    const n = 2;
    const s = SIZE / n;
    for (let x = 0; x < n; x++)
      for (let y = 0; y < n; y++) {
        ctx.fillStyle = shade(color, (rnd() - 0.5) * 0.03);
        ctx.fillRect(x * s, y * s, s, s);
      }
    ctx.fillStyle = shade(color, -0.14);
    for (let i = 0; i < n; i++) {
      ctx.fillRect(i * s, 0, 3, SIZE);
      ctx.fillRect(0, i * s, SIZE, 3);
    }
  } else if (pattern === "wallpaper") {
    ctx.fillStyle = shade(color, -0.04);
    for (let i = 0; i < 4; i++) ctx.fillRect(i * 64, 0, 28, SIZE);
    ctx.fillStyle = shade(color, 0.05);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        ctx.beginPath();
        ctx.arc(i * 64 + 14, j * 64 + 32, 5, 0, Math.PI * 2);
        ctx.fill();
      }
  } else if (pattern === "carpet" || pattern === "concrete") {
    const soft = pattern === "concrete";
    for (let i = 0; i < (soft ? 700 : 9000); i++) {
      ctx.fillStyle =
        rnd() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
      const d = soft ? 4 + rnd() * 24 : 2;
      ctx.beginPath();
      ctx.arc(rnd() * SIZE, rnd() * SIZE, d / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

const canvases = new Map<string, HTMLCanvasElement>();
function canvasFor(pattern: Pattern, color: string) {
  const key = `${pattern}:${color}`;
  let c = canvases.get(key);
  if (!c) canvases.set(key, (c = draw(pattern, color)));
  return c;
}

const textures = new Map<string, THREE.CanvasTexture>();

/** Текстура для геометрії з UV у метрах. */
export function surfaceTexture(pattern: Pattern, color: string) {
  const key = `${pattern}:${color}`;
  let t = textures.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(canvasFor(pattern, color));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / REPEAT_M[pattern]);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    textures.set(key, t);
  }
  return t;
}

const urls = new Map<string, string>();

/** Зображення зразка для списку матеріалів. */
export function swatchUrl(pattern: Pattern, color: string) {
  const key = `${pattern}:${color}`;
  let u = urls.get(key);
  if (!u) urls.set(key, (u = canvasFor(pattern, color).toDataURL()));
  return u;
}
