import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useRoomStore } from "../store/roomStore";
import type { Room } from "../store/roomStore";
import { lampOf } from "./furnitureModels";
import { rotationToYaw, toWorld, wallAnchor } from "./geometry";
import type { Opening, SceneObject } from "./geometry";
import { edgeOf } from "./polygon";

// Світло йде лише з вікон і від ламп. Тіні рахуємо для кількох джерел:
// кожне таке джерело — ще один прохід малювання.
const WINDOW_SHADOWS = 4;
const LAMP_SHADOWS = 4;
const SUN_ANGLE = (35 * Math.PI) / 180; // наскільки згори падає денне світло
const SUN_DISTANCE = 4; // м від вікна назовні
const WARM = "#ffd8a8";
// Наскільки темна тінь: 1 — повністю, 0 — немає. У кімнаті світло
// відбивається від стін, тому справжні тіні м'якші.
const WINDOW_SHADOW_DARKNESS = 0.55;
const LAMP_SHADOW_DARKNESS = 0.5;

/** Денне світло ззовні крізь вікно; стіни навколо вікна його затуляють. */
function WindowLight({
  o,
  rooms,
  shadow,
}: {
  o: Opening;
  rooms: Room[];
  shadow: boolean;
}) {
  const light = useRef<THREE.SpotLight>(null);
  const room = rooms.find((r) => r.id === o.roomId);
  const setup = useMemo(() => {
    if (!room) return null;
    const e = edgeOf(room.points, o.edge);
    const a = wallAnchor(o, rooms);
    const mid = (o.sill + o.height / 2) / 100; // центр вікна, м
    const rise = Math.tan(SUN_ANGLE);
    // Нормаль стіни дивиться в кімнату: джерело — по той бік стіни.
    const [px, pz] = toWorld(
      a.x - e.nx * SUN_DISTANCE * 100,
      a.y - e.ny * SUN_DISTANCE * 100,
    );
    const [tx, tz] = toWorld(a.x + e.nx * 100, a.y + e.ny * 100);
    const reach = SUN_DISTANCE / Math.cos(SUN_ANGLE);
    const half = Math.max(o.width, o.height) / 200 + 0.4;
    return {
      position: [px, mid + SUN_DISTANCE * rise, pz] as const,
      target: [tx, mid - rise, tz] as const,
      angle: Math.min(Math.PI / 3, Math.atan(half / reach) * 1.4),
      far: reach + 15,
    };
  }, [o, room, rooms]);

  useLayoutEffect(() => {
    const l = light.current;
    if (!l || !setup) return;
    l.target.position.set(...setup.target);
    l.target.updateMatrixWorld();
    l.shadow.camera.far = setup.far;
    l.shadow.camera.updateProjectionMatrix();
    l.shadow.needsUpdate = true;
  }, [setup]);

  if (!setup) return null;
  return (
    <spotLight
      ref={light}
      position={setup.position}
      angle={setup.angle}
      penumbra={0.45}
      decay={0}
      intensity={2.6}
      color="#fffaf0"
      castShadow={shadow}
      shadow-intensity={WINDOW_SHADOW_DARKNESS}
      shadow-mapSize={[1024, 1024]}
      shadow-bias={-0.0006}
      shadow-normalBias={0.03}
      shadow-camera-near={0.5}
    />
  );
}

/** Тепле світло лампи з точки під абажуром. */
function LampLight({ o, shadow }: { o: SceneObject; shadow: boolean }) {
  const lamp = lampOf(o.itemId, o.width / 100, o.depth / 100, o.height / 100);
  if (!lamp) return null;
  const [bx, by, bz] = lamp.bulb;
  const yaw = rotationToYaw(o.rotation);
  // Точку повертаємо разом із моделлю.
  const dx = bx * Math.cos(yaw) + bz * Math.sin(yaw);
  const dz = -bx * Math.sin(yaw) + bz * Math.cos(yaw);
  const [x, z] = toWorld(o.x, o.y);
  return (
    <pointLight
      position={[x + dx, (o.elevation ?? 0) / 100 + by, z + dz]}
      color={WARM}
      intensity={7}
      decay={2}
      castShadow={shadow}
      shadow-intensity={LAMP_SHADOW_DARKNESS}
      shadow-mapSize={[512, 512]}
      shadow-bias={-0.002}
      shadow-normalBias={0.03}
      shadow-camera-near={0.08}
      shadow-camera-far={20}
    />
  );
}

export function SceneLights() {
  const rooms = useRoomStore((s) => s.rooms);
  const openings = useRoomStore((s) => s.openings);
  const objects = useRoomStore((s) => s.objects);
  const evening = useRoomStore((s) => s.evening);
  const shadows = useRoomStore((s) => s.shadows);
  const windows = evening ? [] : openings.filter((o) => o.kind === "window");
  const lamps = objects.filter((o) =>
    lampOf(o.itemId, o.width, o.depth, o.height),
  );
  return (
    <>
      {/* Розсіяне світло, щоб кімната без вікон і ламп не була чорною. */}
      <hemisphereLight
        args={evening ? ["#c9cbe0", "#8a8478", 0.35] : ["#ffffff", "#cfc8bd", 1.05]}
      />
      {windows.map((o, i) => (
        <WindowLight
          key={o.id}
          o={o}
          rooms={rooms}
          shadow={shadows && i < WINDOW_SHADOWS}
        />
      ))}
      {lamps.map((o, i) => (
        <LampLight key={o.id} o={o} shadow={shadows && i < LAMP_SHADOWS} />
      ))}
    </>
  );
}
