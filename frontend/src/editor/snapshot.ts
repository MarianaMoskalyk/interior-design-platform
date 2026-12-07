import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { useRoomStore } from "../store/roomStore";
import { snapshotName } from "./walk";

/** Знімок поточного 3D-вигляду; null — сцени немає (2D чи без WebGL). */
let take: (() => string) | null = null;

/** Реєструє сцену для знімка. Ставиться всередину Canvas. */
export function SnapshotSource() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    // Малюємо кадр і одразу читаємо: буфер ще не очищено.
    const own = () => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL("image/png");
    };
    take = own;
    return () => {
      if (take === own) take = null;
    };
  }, [gl, scene, camera]);
  return null;
}

/** Зберігає PNG із тим, що зараз видно в 3D. */
export function downloadSnapshot() {
  if (!take) return false;
  const a = document.createElement("a");
  a.href = take();
  a.download = snapshotName(useRoomStore.getState().projectName);
  a.click();
  return true;
}
