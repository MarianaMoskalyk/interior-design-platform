import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { OrbitControls, TransformControls } from "@react-three/drei";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  House,
} from "lucide-react";
import type { Surface } from "../calc/estimate";
import { beginAction, endAction } from "../store/history";
import { useRoomStore } from "../store/roomStore";
import { surfaceTexture } from "../store/textures";
import { findMaterial } from "./useEstimate";
import { IconButton } from "../ui";
import { furnitureGeometry, openingGeometry } from "./furnitureModels";
import { SEVERITY_COLOR, useSeverity } from "./useIssues";
import type { Severity } from "./useIssues";
import { modifiers } from "./shortcuts";
import { allowItemDrop, droppedItem } from "./dnd";
import {
  WALLS,
  isHorizontal,
  rotationToYaw,
  toPlan,
  toWorld,
  wallAnchor,
  yawToRotation,
} from "./geometry";
import type { Opening, RoomDimensions, SceneObject, Wall } from "./geometry";

type Orbit = ComponentRef<typeof OrbitControls>;
type Gizmo = ComponentRef<typeof TransformControls>;

const T = 0.12; // товщина стіни, м
const ACCENT = "#6557e0";
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const enableOrbit = (orbit: Orbit | null, enabled: boolean) => {
  if (orbit) orbit.enabled = enabled;
};
const noRaycast = () => null;

/** Стіна з прямокутних шматків навколо прорізів (прорізи не перетинаються). */
function wallGeometry(wall: Wall, openings: Opening[], room: RoomDimensions) {
  const { length: L, width: W, height: H } = room;
  const horizontal = isHorizontal(wall);
  const len = horizontal ? L : W;
  const boxes: [number, number, number, number][] = []; // від, до, низ, верх
  const extra = horizontal ? T : 0; // кути закривають північна й південна
  let from = -extra;
  const sorted = openings
    .filter((o) => o.wall === wall)
    .sort((p, q) => p.offset - q.offset);
  for (const o of sorted) {
    const a = (o.offset - o.width / 2) / 100;
    const b = (o.offset + o.width / 2) / 100;
    const low = o.sill / 100;
    const high = (o.sill + o.height) / 100;
    boxes.push([from, a, 0, H], [a, b, 0, low], [a, b, high, H]);
    from = b;
  }
  boxes.push([from, len + extra, 0, H]);

  const out = wall === "north" || wall === "west" ? -1 : 1;
  const across = (out * ((horizontal ? W : L) + T)) / 2;
  const parts = boxes
    .filter(([a, b, lo, hi]) => b - a > 0.001 && hi - lo > 0.001)
    .map(([a, b, lo, hi]) => {
      const along = (a + b) / 2 - len / 2;
      const y = (lo + hi) / 2;
      return horizontal
        ? new THREE.BoxGeometry(b - a, hi - lo, T).translate(along, y, across)
        : new THREE.BoxGeometry(T, hi - lo, b - a).translate(across, y, along);
    });
  // Проріз на всю стіну: лишаємо невидимо тонкий шматок замість порожнечі.
  if (!parts.length) parts.push(new THREE.BoxGeometry(0.001, 0.001, 0.001));
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  // UV у метрах, щоб малюнок був однаковий на всіх шматках стіни.
  const pos = merged.getAttribute("position");
  const uv = merged.getAttribute("uv");
  for (let i = 0; i < pos.count; i++)
    uv.setXY(i, horizontal ? pos.getX(i) : pos.getZ(i), pos.getY(i));
  return merged;
}

/** Матеріал поверхні; вибрану на вкладці «Матеріали» трохи підсвічено. */
function SurfaceMaterialView({ surface }: { surface: Surface }) {
  const { materialId, color } = useRoomStore((s) => s.surfaces[surface]);
  const active = useRoomStore(
    (s) => s.leftTab === "materials" && s.activeSurface === surface,
  );
  const pattern = findMaterial(materialId)?.pattern ?? "plain";
  return (
    <meshStandardMaterial
      map={surfaceTexture(pattern, color)}
      roughness={0.9}
      emissive={ACCENT}
      emissiveIntensity={active ? 0.035 : 0}
    />
  );
}

/** Клік по поверхні вибирає її, якщо відкрито вкладку «Матеріали». */
const surfaceClick = (surface: Surface) => (e: ThreeEvent<MouseEvent>) => {
  const s = useRoomStore.getState();
  if (s.leftTab !== "materials" || e.delta > 4) return;
  e.stopPropagation();
  s.select(null);
  s.setActiveSurface(surface);
};

function FlatSurface({
  surface,
  y,
  ref,
}: {
  surface: "floor" | "ceiling";
  y: number;
  ref?: React.Ref<THREE.Mesh>;
}) {
  const { length, width } = useRoomStore((s) => s.dimensions);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(length, width);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * length, uv.getY(i) * width);
    return g;
  }, [length, width]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      ref={ref}
      geometry={geometry}
      position={[0, y, 0]}
      rotation={[surface === "floor" ? -Math.PI / 2 : Math.PI / 2, 0, 0]}
      receiveShadow={surface === "floor"}
      raycast={raycastIfVisible}
      onClick={surfaceClick(surface)}
    >
      <SurfaceMaterialView surface={surface} />
    </mesh>
  );
}

/** Камера з внутрішнього боку стіни? */
const wallFacesCamera = (wall: Wall, p: THREE.Vector3, room: RoomDimensions) =>
  ({
    north: p.z > -room.width / 2,
    south: p.z < room.width / 2,
    west: p.x > -room.length / 2,
    east: p.x < room.length / 2,
  })[wall];

// Raycaster не зважає на visible, тому приховані стіни вимикаємо самі.
function raycastIfVisible(
  this: THREE.Mesh,
  raycaster: THREE.Raycaster,
  hits: THREE.Intersection[],
) {
  if (!this.visible) return;
  let hidden = false;
  this.traverseAncestors((o) => {
    if (!o.visible) hidden = true;
  });
  if (hidden) return;
  THREE.Mesh.prototype.raycast.call(this, raycaster, hits);
}

/** Де промінь влучає в одну з видимих стін. */
function rayToWall(
  ray: THREE.Ray,
  room: RoomDimensions,
  camera: THREE.Camera,
  showAll: boolean,
) {
  let best: { wall: Wall; offset: number; t: number } | null = null;
  for (const wall of WALLS) {
    if (!showAll && !wallFacesCamera(wall, camera.position, room)) continue;
    const horizontal = isHorizontal(wall);
    const sign = wall === "north" || wall === "west" ? -1 : 1;
    const at = (sign * (horizontal ? room.width : room.length)) / 2;
    const d = horizontal ? ray.direction.z : ray.direction.x;
    if (Math.abs(d) < 1e-6) continue;
    const t = (at - (horizontal ? ray.origin.z : ray.origin.x)) / d;
    if (t <= 0) continue;
    const p = ray.at(t, new THREE.Vector3());
    const len = horizontal ? room.length : room.width;
    const s = (horizontal ? p.x : p.z) + len / 2;
    if (s < 0 || s > len || p.y < -0.5 || p.y > room.height + 0.5) continue;
    if (!best || t < best.t) best = { wall, offset: s * 100, t };
  }
  return best;
}

function OpeningItem({
  o,
  room,
  severity,
  selected,
  onPick,
}: {
  o: Opening;
  room: RoomDimensions;
  severity?: Severity;
  selected: boolean;
  onPick: (id: string) => void;
}) {
  const dragOpening = useRoomStore((s) => s.dragOpening);
  const orbit = useThree((s) => s.controls) as Orbit | null;
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const { x, y, rotation } = wallAnchor(o.wall, o.offset, room);
  const [wx, wz] = toWorld(x, y, room);

  // Слухаємо вікно: перейшовши на іншу стіну, компонент монтується заново,
  // і захоплення вказівника на меші загубилося б.
  const startDrag = (e: ThreeEvent<PointerEvent>) => {
    if (!selected || e.button !== 0) return;
    e.stopPropagation();
    enableOrbit(orbit, false);
    beginAction();
    const { clientX, clientY } = e.nativeEvent;
    let moved = false;
    const move = (ev: PointerEvent) => {
      moved ||= Math.hypot(ev.clientX - clientX, ev.clientY - clientY) > 4;
      if (!moved) return;
      const ray = pointerRay(ev, gl.domElement, camera);
      const { showAllWalls } = useRoomStore.getState();
      const hit = rayToWall(ray, room, camera, showAllWalls);
      if (hit)
        dragOpening(
          o.id,
          { wall: hit.wall, offset: hit.offset },
          ev.shiftKey,
        );
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      endAction();
      enableOrbit(orbit, true);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const handlers = {
    raycast: raycastIfVisible,
    onPointerDown: startDrag,
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta <= 4) onPick(o.id);
    },
  };

  return (
    <group
      position={[wx, o.sill / 100, wz]}
      rotation={[0, rotationToYaw(rotation), 0]}
    >
      <group position={[0, 0, -T / 2]}>
        <mesh
          geometry={openingGeometry(o.kind, o.width, o.height, o.flip, T)}
          dispose={null}
          castShadow
          {...handlers}
        >
          <meshStandardMaterial vertexColors roughness={0.7} />
        </mesh>
        {o.kind === "window" && (
          <mesh position={[0, o.height / 200, 0]} {...handlers}>
            <boxGeometry args={[o.width / 100 - 0.05, o.height / 100 - 0.05, 0.02]} />
            <meshStandardMaterial
              color="#bcdcf2"
              transparent
              opacity={0.35}
              roughness={0.1}
            />
          </mesh>
        )}
        {(selected || severity) && (
          <Outline
            o={{ width: o.width, height: o.height, depth: T * 100 + 4 }}
            severity={severity}
          />
        )}
      </group>
    </group>
  );
}

function pointerRay(
  e: { clientX: number; clientY: number },
  el: Element,
  camera: THREE.Camera,
) {
  const r = el.getBoundingClientRect();
  const caster = new THREE.Raycaster();
  caster.setFromCamera(
    new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2,
    ),
    camera,
  );
  return caster.ray;
}

function WallItem({
  wall,
  onPick,
}: {
  wall: Wall;
  onPick: (id: string) => void;
}) {
  const room = useRoomStore((s) => s.dimensions);
  const openings = useRoomStore((s) => s.openings);
  const selectedId = useRoomStore((s) => s.selectedId);
  const showAll = useRoomStore((s) => s.showAllWalls);
  const severity = useSeverity();
  const group = useRef<THREE.Group>(null);
  const geometry = useMemo(
    () => wallGeometry(wall, openings, room),
    [wall, openings, room],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Стіни між камерою та кімнатою ховаємо, щоб було видно інтер'єр.
  useFrame(({ camera }) => {
    if (group.current)
      group.current.visible =
        showAll || wallFacesCamera(wall, camera.position, room);
  });

  return (
    <group ref={group}>
      <mesh
        geometry={geometry}
        receiveShadow
        raycast={raycastIfVisible}
        onClick={surfaceClick("wall")}
      >
        <SurfaceMaterialView surface="wall" />
      </mesh>
      {openings
        .filter((o) => o.wall === wall)
        .map((o) => (
          <OpeningItem
            key={o.id}
            o={o}
            room={room}
            severity={severity.get(o.id)}
            selected={o.id === selectedId}
            onPick={onPick}
          />
        ))}
    </group>
  );
}

function Room({ onPick }: { onPick: (id: string) => void }) {
  const H = useRoomStore((s) => s.dimensions.height);
  const ceiling = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    if (ceiling.current) ceiling.current.visible = camera.position.y < H;
  });
  return (
    <group>
      <FlatSurface surface="floor" y={0} />
      {WALLS.map((wall) => (
        <WallItem key={wall} wall={wall} onPick={onPick} />
      ))}
      <FlatSurface surface="ceiling" y={H} ref={ceiling} />
    </group>
  );
}

function Outline({
  o,
  severity,
}: {
  o: { width: number; depth: number; height: number };
  severity?: Severity;
}) {
  const geometry = useMemo(() => {
    const pad = 0.02;
    const box = new THREE.BoxGeometry(
      o.width / 100 + pad,
      o.height / 100 + pad,
      o.depth / 100 + pad,
    );
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [o.width, o.height, o.depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments
      geometry={geometry}
      position={[0, o.height / 200, 0]}
      raycast={noRaycast}
    >
      <lineBasicMaterial
        color={severity ? SEVERITY_COLOR[severity] : ACCENT}
        depthTest={false} transparent />
    </lineSegments>
  );
}

interface ObjectProps {
  o: SceneObject;
  room: RoomDimensions;
  severity?: Severity;
  selected: boolean;
  onPick: (id: string) => void;
  gizmoRef: React.RefObject<Gizmo | null>;
}

const SceneItem = memo(function SceneItem({
  o,
  room,
  severity,
  selected,
  onPick,
  gizmoRef,
}: ObjectProps) {
  const [group, setGroup] = useState<THREE.Group | null>(null);
  const tool = useRoomStore((s) => s.tool);
  const dragObject = useRoomStore((s) => s.dragObject);
  const rotateObject = useRoomStore((s) => s.rotateObject);
  const orbit = useThree((s) => s.controls) as Orbit | null;
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const [wx, wz] = toWorld(o.x, o.y, room);

  // Вибраний об'єкт можна тягнути по підлозі безпосередньо.
  const floorPoint = (e: ThreeEvent<PointerEvent>) => {
    const p = e.ray.intersectPlane(FLOOR, new THREE.Vector3());
    return p && toPlan(p.x, p.z, room);
  };
  const stopDrag = () => {
    if (!grab.current) return;
    grab.current = null;
    endAction();
    enableOrbit(orbit, true);
  };

  const handleChange = () => {
    if (!group) return;
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion);
    const yaw = Math.atan2(front.x, front.z);
    const free = modifiers.shift;
    if (tool === "rotate") rotateObject(o.id, yawToRotation(yaw), free);
    else {
      const p = toPlan(group.position.x, group.position.z, room);
      dragObject(
        o.id,
        {
          x: Math.abs(p.x - o.x) > 0.06 ? p.x : undefined,
          y: Math.abs(p.y - o.y) > 0.06 ? p.y : undefined,
        },
        free,
      );
    }
    // Сховище могло повернути об'єкт у межі кімнати — показуємо саме це.
    const now = useRoomStore.getState().objects.find((x) => x.id === o.id);
    if (!now) return;
    const [nx, nz] = toWorld(now.x, now.y, room);
    group.position.set(nx, 0, nz);
    group.rotation.set(0, rotationToYaw(now.rotation), 0);
  };

  return (
    <>
      <group
        ref={setGroup}
        position={[wx, 0, wz]}
        rotation={[0, rotationToYaw(o.rotation), 0]}
      >
        <mesh
          geometry={furnitureGeometry(o.itemId, o.width, o.depth, o.height)}
          dispose={null}
          castShadow
          receiveShadow
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta <= 4) onPick(o.id);
          }}
          onPointerDown={(e) => {
            const axis = (
              gizmoRef.current as unknown as { axis?: string | null }
            )?.axis;
            if (!selected || tool === "rotate" || axis || e.button !== 0)
              return;
            const p = floorPoint(e);
            if (!p) return;
            e.stopPropagation();
            (e.target as Element).setPointerCapture(e.pointerId);
            beginAction();
            grab.current = { dx: o.x - p.x, dy: o.y - p.y };
            enableOrbit(orbit, false);
          }}
          onPointerMove={(e) => {
            if (!grab.current) return;
            const p = floorPoint(e);
            if (p)
              dragObject(
                o.id,
                { x: p.x + grab.current.dx, y: p.y + grab.current.dy },
                e.shiftKey,
              );
          }}
          onPointerUp={stopDrag}
          onLostPointerCapture={stopDrag}
        >
          <meshStandardMaterial vertexColors roughness={0.85} />
        </mesh>
        {(selected || severity) && <Outline o={o} severity={severity} />}
      </group>
      {selected && group && (tool === "move" || tool === "rotate") && (
        <TransformControls
          ref={gizmoRef}
          object={group}
          mode={tool === "move" ? "translate" : "rotate"}
          showX={tool === "move"}
          showZ={tool === "move"}
          showY={tool === "rotate"}
          size={0.75}
          onMouseDown={beginAction}
          onMouseUp={endAction}
          onObjectChange={handleChange}
        />
      )}
    </>
  );
});

function CameraRig({ controls }: { controls: React.RefObject<Orbit | null> }) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const { length, width, height } = useRoomStore((s) => s.dimensions);
  useEffect(() => {
    homeView(camera, controls.current, { length, width, height });
    invalidate();
  }, [camera, controls, invalidate, length, width, height]);
  return null;
}

function homeView(camera: THREE.Camera, orbit: Orbit | null, room: RoomDimensions) {
  const size = Math.max(room.length, room.width, room.height);
  camera.position.set(size * 0.55, size * 1.05, size * 1.55);
  if (!orbit) return;
  orbit.target.set(0, room.height * 0.3, 0);
  orbit.update();
}

export default function Room3DScene() {
  const room = useRoomStore((s) => s.dimensions);
  const objects = useRoomStore((s) => s.objects);
  const selectedId = useRoomStore((s) => s.selectedId);
  const select = useRoomStore((s) => s.select);
  const severity = useSeverity();
  const orbit = useRef<Orbit>(null);
  const gizmo = useRef<Gizmo>(null);
  const size = Math.max(room.length, room.width, room.height);

  // Клік по ручці gizmo не повинен вибирати те, що за нею.
  const onGizmo = () =>
    Boolean((gizmo.current as unknown as { axis?: string | null })?.axis);
  const pick = useCallback(
    (id: string) => {
      if (!onGizmo()) select(id);
    },
    [select],
  );

  const addItem = useRoomStore((s) => s.addItem);
  const onDrop = (e: React.DragEvent) => {
    const item = droppedItem(e);
    const camera = orbit.current?.object;
    if (!item || !camera) return;
    e.preventDefault();
    const ray = pointerRay(e, e.currentTarget, camera);
    if (item.category === "door" || item.category === "window") {
      const { showAllWalls } = useRoomStore.getState();
      const hit = rayToWall(ray, room, camera, showAllWalls);
      if (hit) {
        addItem(item, wallAnchor(hit.wall, hit.offset, room));
        return;
      }
    }
    const p = ray.intersectPlane(FLOOR, new THREE.Vector3());
    if (p) addItem(item, toPlan(p.x, p.z, room));
  };

  const orbitBy = (azimuth: number, polar: number) => {
    const c = orbit.current;
    if (!c) return;
    c.setAzimuthalAngle(c.getAzimuthalAngle() + azimuth);
    c.setPolarAngle(c.getPolarAngle() + polar);
    c.update();
  };

  return (
    <>
      <Canvas
        camera={{ fov: 45, near: 0.05, far: 200 }}
        shadows="percentage"
        dpr={[1, 2]}
        frameloop="demand"
        onDragOver={allowItemDrop}
        onDrop={onDrop}
        onPointerMissed={() => {
          if (!onGizmo()) select(null);
        }}
      >
        <color attach="background" args={["#ecedf5"]} />
        <hemisphereLight args={["#ffffff", "#cfc8bd", 1.7]} />
        <directionalLight
          position={[size * 0.5, size * 1.4, size * 0.7]}
          intensity={1.5}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
          shadow-camera-left={-size}
          shadow-camera-right={size}
          shadow-camera-top={size}
          shadow-camera-bottom={-size}
          shadow-camera-far={size * 5}
        />
        <Room onPick={pick} />
        {objects.map((o) => (
          <SceneItem
            key={o.id}
            o={o}
            room={room}
            severity={severity.get(o.id)}
            selected={o.id === selectedId}
            onPick={pick}
            gizmoRef={gizmo}
          />
        ))}
        <OrbitControls
          ref={orbit}
          makeDefault
          enableDamping={false}
          maxPolarAngle={Math.PI / 2.02}
          minDistance={0.8}
          maxDistance={size * 4}
        />
        <CameraRig controls={orbit} />
      </Canvas>

      <div
        role="group"
        aria-label="Камера"
        className="absolute bottom-20 right-4 size-28 rounded-full bg-surface/95 border border-line shadow-lg grid grid-cols-3 grid-rows-3 place-items-center p-1"
      >
        <IconButton className="col-start-2 size-8!" label="Камера вище" onClick={() => orbitBy(0, -0.2)}>
          <ChevronUp size={18} />
        </IconButton>
        <IconButton className="col-start-1 row-start-2 size-8!" label="Повернути камеру ліворуч" onClick={() => orbitBy(-Math.PI / 8, 0)}>
          <ChevronLeft size={18} />
        </IconButton>
        <IconButton
          className="col-start-2 row-start-2 size-8!"
          label="Показати всю кімнату"
          onClick={() => {
            const c = orbit.current;
            if (c) homeView(c.object, c, room);
          }}
        >
          <House size={17} />
        </IconButton>
        <IconButton className="col-start-3 row-start-2 size-8!" label="Повернути камеру праворуч" onClick={() => orbitBy(Math.PI / 8, 0)}>
          <ChevronRight size={18} />
        </IconButton>
        <IconButton className="col-start-2 row-start-3 size-8!" label="Камера нижче" onClick={() => orbitBy(0, 0.2)}>
          <ChevronDown size={18} />
        </IconButton>
      </div>
    </>
  );
}
