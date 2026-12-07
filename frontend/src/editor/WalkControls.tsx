import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { activeRoom, useRoomStore } from "../store/roomStore";
import type { Point } from "./geometry";
import {
  EYE_HEIGHT,
  WALK_SPEED,
  startPoint,
  step,
  walkDelta,
} from "./walk";

const FORWARD: Record<string, number> = {
  KeyW: 1,
  ArrowUp: 1,
  KeyS: -1,
  ArrowDown: -1,
};
const RIGHT: Record<string, number> = {
  KeyD: 1,
  ArrowRight: 1,
  KeyA: -1,
  ArrowLeft: -1,
};
/** Ширший кут огляду: у кімнаті 45° — наче в трубу. */
const WALK_FOV = 70;
const LOOK = 0.005; // радіан на піксель
const MAX_PITCH = 1.2;

/** Камера на висоті очей: клавіші ведуть, перетягування мишею повертає голову. */
export function WalkControls() {
  const get = useThree((s) => s.get);
  const dom = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  const pos = useRef<Point>(startPoint(activeRoom(useRoomStore.getState())));
  const yaw = useRef(0);
  const pitch = useRef(0);
  const keys = useRef(new Set<string>());

  useEffect(() => {
    const lens = (fov: number) => {
      const camera = get().camera;
      if (!(camera instanceof THREE.PerspectiveCamera)) return 0;
      const was = camera.fov;
      camera.fov = fov;
      camera.updateProjectionMatrix();
      return was;
    };
    const fov = lens(WALK_FOV);
    invalidate();

    const typing = (e: KeyboardEvent) =>
      (e.target as HTMLElement | null)?.closest?.(
        "input, textarea, select, [contenteditable]",
      );
    const onDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      // Esc виходить і в редакторі, і на сторінці перегляду.
      if (e.code === "Escape" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        useRoomStore.getState().setWalking(false);
        return;
      }
      if (!(e.code in FORWARD || e.code in RIGHT)) return;
      e.preventDefault();
      keys.current.add(e.code);
      invalidate();
    };
    const onUp = (e: KeyboardEvent) => keys.current.delete(e.code);
    const onBlur = () => keys.current.clear();

    let last: { x: number; y: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
      dom.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!last) return;
      yaw.current -= (e.clientX - last.x) * LOOK;
      pitch.current = THREE.MathUtils.clamp(
        pitch.current - (e.clientY - last.y) * LOOK,
        -MAX_PITCH,
        MAX_PITCH,
      );
      last = { x: e.clientX, y: e.clientY };
      invalidate();
    };
    const onPointerUp = () => {
      last = null;
    };

    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("pointercancel", onPointerUp);
      if (fov) lens(fov);
    };
  }, [get, dom, invalidate]);

  useFrame(({ camera }, dt) => {
    let forward = 0;
    let right = 0;
    for (const k of keys.current) {
      forward += FORWARD[k] ?? 0;
      right += RIGHT[k] ?? 0;
    }
    if (forward || right) {
      const { rooms, openings } = useRoomStore.getState();
      const d = walkDelta(
        { forward, right },
        yaw.current,
        WALK_SPEED * Math.min(dt, 0.1),
      );
      pos.current = step(pos.current, d.x, d.y, rooms, openings);
      invalidate(); // поки клавіша затиснута, кадри йдуть далі
    }
    camera.position.set(pos.current.x / 100, EYE_HEIGHT, pos.current.y / 100);
    camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");
  });
  return null;
}
