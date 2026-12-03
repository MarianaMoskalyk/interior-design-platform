import { useEffect, useState } from "react";
import { Box } from "lucide-react";
import type { SavedScene } from "../api/projectData";

const cache = new Map<string, string>();
const CACHE_LIMIT = 100;
// Малюємо по одному зображенню, щоб сторінка не зависала.
let queue: Promise<unknown> = Promise.resolve();

function image(
  key: string,
  scene: SavedScene,
  scale: number,
  wanted: () => boolean,
) {
  const job = queue.then(async () => {
    if (!wanted()) return null;
    const hit = cache.get(key);
    if (hit) return hit;
    // Three.js вантажимо, лише коли є що малювати.
    const { renderRoom } = await import("./roomPreview");
    await new Promise((r) => setTimeout(r, 0));
    const url = renderRoom(scene, scale);
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    cache.set(key, url);
    return url;
  });
  queue = job.catch(() => null);
  return job;
}

interface Props {
  cacheKey: string;
  scene: SavedScene | null;
  className?: string;
  scale?: number;
}

export default function RoomImage({
  cacheKey,
  scene,
  className = "",
  scale = 1,
}: Props) {
  const [loaded, setLoaded] = useState<{ key: string; url: string } | null>(
    null,
  );
  const url =
    cache.get(cacheKey) ?? (loaded?.key === cacheKey ? loaded.url : null);

  useEffect(() => {
    if (!scene || cache.has(cacheKey)) return;
    let active = true;
    image(cacheKey, scene, scale, () => active).then(
      (u) => active && u && setLoaded({ key: cacheKey, url: u }),
      () => {}, // без WebGL лишається значок
    );
    return () => {
      active = false;
    };
  }, [cacheKey, scene, scale]);

  return (
    <span
      className={`grid place-items-center overflow-hidden bg-canvas text-ink-3 ${className}`}
    >
      {url ? (
        <img src={url} alt="" className="size-full object-contain" />
      ) : (
        <Box size={36} strokeWidth={1.4} />
      )}
    </span>
  );
}
