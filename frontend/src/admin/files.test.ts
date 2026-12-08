import { describe, expect, it } from "vitest";
import { fitSize, isGlb, toBase64 } from "./files";

const glb = (length = 20) => {
  const b = new Uint8Array(length);
  b.set([...("glTF")].map((c) => c.charCodeAt(0)));
  const v = new DataView(b.buffer);
  v.setUint32(4, 2, true);
  v.setUint32(8, length, true);
  return b;
};

describe("файли адміністратора", () => {
  it("зменшує фото, зберігаючи пропорції", () => {
    expect(fitSize(1600, 1200)).toEqual({ w: 320, h: 240 });
    expect(fitSize(100, 400)).toEqual({ w: 80, h: 320 });
    expect(fitSize(200, 100)).toEqual({ w: 200, h: 100 });
  });

  it("кодує великі файли в base64", () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 256);
    const back = Uint8Array.from(atob(toBase64(bytes)), (c) => c.charCodeAt(0));
    expect(back).toEqual(bytes);
  });

  it("впізнає .glb", () => {
    expect(isGlb(glb())).toBe(true);
    expect(isGlb(glb().subarray(0, 19))).toBe(false);
    const wrongLength = glb(24);
    new DataView(wrongLength.buffer).setUint32(8, 99, true);
    expect(isGlb(wrongLength)).toBe(false);
    expect(isGlb(new TextEncoder().encode("hello world, not a model"))).toBe(false);
  });
});
