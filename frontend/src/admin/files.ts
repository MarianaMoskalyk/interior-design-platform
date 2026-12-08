// Файли з форми адміністратора: фото предмета й модель .glb.

/** Найбільша сторона фото, px: картці каталогу більше не треба. */
export const PHOTO_SIDE = 320;
/** Так само на сервері: довжина рядка data:… */
export const PHOTO_MAX = 400_000;
export const MODEL_MAX_MB = 8;

/** Розмір у межах side зі збереженням пропорцій. */
export function fitSize(w: number, h: number, side = PHOTO_SIDE) {
  const k = Math.min(1, side / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Зменшує фото й повертає data:image/webp (або jpeg, якщо браузер не вміє webp). */
export async function shrinkPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Оберіть зображення");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Не вдалося прочитати зображення");
  }
  const { w, h } = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  for (const quality of [0.85, 0.7, 0.5]) {
    let url = canvas.toDataURL("image/webp", quality);
    if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", quality);
    if (url.length <= PHOTO_MAX) return url;
  }
  throw new Error("Фото завелике навіть після зменшення");
}

/** Байти файлу → base64 частинами, щоб не переповнити стек. */
export function toBase64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** Чи схожий файл на glTF 2.0 (.glb): перевіряємо ще до відправки. */
export function isGlb(bytes: Uint8Array) {
  if (bytes.length < 20) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return (
    String.fromCharCode(...bytes.subarray(0, 4)) === "glTF" &&
    view.getUint32(4, true) === 2 &&
    view.getUint32(8, true) === bytes.length
  );
}
