import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { OrbitControls, TransformControls } from "@react-three/drei";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Camera,
  Footprints,
  House,
  X,
} from "lucide-react";
import { BASEBOARD_CM, TILE_BAND } from "../calc/estimate";
import { isOpeningCategory } from "./catalogData";
import { archOf, isWallItem } from "../store/catalog";
import type { Surface } from "../calc/estimate";
import { beginAction, endAction } from "../store/history";
import { useSync } from "../store/projectSync";
import { activeRoom, useRoomStore } from "../store/roomStore";
import type { Room } from "../store/roomStore";
import { surfaceTexture } from "../store/textures";
import { findMaterial } from "./useEstimate";
import { IconButton } from "../ui";
import { WALL_THICKNESS as T, flatGeometry, wallGeometry } from "./wallGeometry";
import { furnitureGeometry, lampOf, openingGeometry } from "./furnitureModels";
import { SceneLights } from "./SceneLights";
import { useModelVersion } from "./uploadedModels";
import { WalkControls } from "./WalkControls";
import { SnapshotSource, downloadSnapshot } from "./snapshot";
import { LowerFloors } from "./LowerFloors";
import { RoofView } from "./RoofView";
import { SEVERITY_COLOR, useSeverity } from "./useIssues";
import type { Severity } from "./useIssues";
import { modifiers } from "./shortcuts";
import { allowItemDrop, droppedItem } from "./dnd";
import {
  holesIn,
  nearestWall,
  rotationToYaw,
  toPlan,
  toWorld,
  wallAnchor,
  yawToRotation,
} from "./geometry";
import type { Opening, SceneObject, WallPlace } from "./geometry";
import { boundsOf, edgeOf, edgesOf } from "./polygon";
import type { Edge } from "./polygon";

type Orbit = ComponentRef<typeof OrbitControls>;
type Gizmo = ComponentRef<typeof TransformControls>;

const ACCENT = "#4f6bed";
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const enableOrbit = (orbit: Orbit | null, enabled: boolean) => {
  if (orbit) orbit.enabled = enabled;
};
const noRaycast = () => null;

// Невидима копія стіни чи стелі, що лише відкидає тінь. Справжні стіни
// ховаються від камери, а світло з вікна вони мають затуляти завжди.
const SHADOW_ONLY = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false,
  side: THREE.DoubleSide,
});
function ShadowCaster({
  geometry,
  y = 0,
}: {
  geometry: THREE.BufferGeometry;
  y?: number;
}) {
  return (
    <mesh
      geometry={geometry}
      material={SHADOW_ONLY}
      position={[0, y, 0]}
      castShadow
      raycast={noRaycast}
      dispose={null}
    />
  );
}

/** Абажур світиться сам; від нього не має бути тіні. */
const LAMP_GLOW = new THREE.MeshBasicMaterial({ color: "#fff0d2" });

/** Матеріал поверхні; вибрану на вкладці «Матеріали» трохи підсвічено. */
function SurfaceMaterialView({
  room,
  surface,
  chosen,
}: {
  room: Room;
  surface: Surface;
  chosen?: boolean;
}) {
  const { materialId, color } = room.surfaces[surface];
  const active = useRoomStore(
    (s) =>
      s.leftTab === "materials" &&
      s.activeSurface === surface &&
      activeRoom(s).id === room.id,
  );
  const pattern = findMaterial(materialId)?.pattern ?? "plain";
  return (
    <meshStandardMaterial
      map={surfaceTexture(pattern, color)}
      roughness={0.9}
      emissive={ACCENT}
      emissiveIntensity={chosen ? 0.2 : active ? 0.035 : 0}
    />
  );
}

/**
 * Клік по поверхні робить кімнату активною. На вкладці «Матеріали» він
 * вибирає поверхню, а на інших — стіну.
 */
const surfaceClick =
  (roomId: string, surface: Surface, edge?: number) =>
  (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4 || useSync.getState().viewOnly) return;
    e.stopPropagation();
    const s = useRoomStore.getState();
    s.select(null);
    s.setActiveRoom(roomId);
    if (s.leftTab === "materials") s.setActiveSurface(surface);
    else if (edge !== undefined)
      s.selectPart({ kind: "wall", roomId, index: edge });
  };

function FlatSurface({
  room,
  surface,
  ref,
}: {
  room: Room;
  surface: "floor" | "ceiling";
  ref?: React.Ref<THREE.Mesh>;
}) {
  const floor = surface === "floor";
  const geometry = useMemo(
    () => flatGeometry(room.points, floor),
    [room.points, floor],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <>
      <mesh
        ref={ref}
        geometry={geometry}
        position={[0, floor ? 0 : room.height, 0]}
        receiveShadow
        raycast={raycastIfVisible}
        onClick={surfaceClick(room.id, surface)}
      >
        <SurfaceMaterialView room={room} surface={surface} />
      </mesh>
      {!floor && <ShadowCaster geometry={geometry} y={room.height} />}
    </>
  );
}

/** Камера з внутрішнього боку стіни? */
const wallFacesCamera = (e: Edge, p: THREE.Vector3) =>
  (p.x * 100 - e.a.x) * e.nx + (p.z * 100 - e.a.y) * e.ny > 0;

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
  rooms: Room[],
  camera: THREE.Camera,
  showAll: boolean,
) {
  let best: (WallPlace & { t: number }) | null = null;
  for (const room of rooms)
    edgesOf(room.points).forEach((e, edge) => {
      if (!showAll && !wallFacesCamera(e, camera.position)) return;
      const { origin: o, direction: d } = ray;
      const slope = d.x * e.nx + d.z * e.ny;
      if (Math.abs(slope) < 1e-6) return;
      const t =
        -((o.x * 100 - e.a.x) * e.nx + (o.z * 100 - e.a.y) * e.ny) /
        (slope * 100);
      if (t <= 0 || (best && t >= best.t)) return;
      const p = ray.at(t, new THREE.Vector3());
      const offset =
        (p.x * 100 - e.a.x) * e.tx + (p.z * 100 - e.a.y) * e.ty;
      if (offset < 0 || offset > e.length) return;
      if (p.y < -0.5 || p.y > room.height + 0.5) return;
      best = { roomId: room.id, edge, offset, t };
    });
  return best as WallPlace | null;
}

function OpeningItem({
  o,
  rooms,
  severity,
  selected,
  onPick,
}: {
  o: Opening;
  rooms: Room[];
  severity?: Severity;
  selected: boolean;
  onPick: (id: string) => void;
}) {
  const dragOpening = useRoomStore((s) => s.dragOpening);
  const orbit = useThree((s) => s.controls) as Orbit | null;
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const { x, y, rotation } = wallAnchor(o, rooms);
  const [wx, wz] = toWorld(x, y);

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
      const hit = rayToWall(ray, rooms, camera, showAllWalls);
      if (hit) {
        const { roomId, edge, offset } = hit;
        dragOpening(o.id, { roomId, edge, offset }, ev.shiftKey);
      }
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
          geometry={openingGeometry(o.kind, o.width, o.height, o.flip, T, o.sill, archOf(o.itemId))}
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

const BOARD_H = 0.08; // висота плінтуса, м
const BOARD_D = 0.016; // товщина, м

/** Ділянки стіни (см від її початку), уздовж яких іде плінтус. */
function baseboardPieces(
  room: Room,
  edge: number,
  openings: Opening[],
  rooms: Room[],
) {
  const length = edgeOf(room.points, edge).length;
  const pieces: [number, number][] = [];
  let from = 0;
  for (const h of holesIn(room, edge, openings, rooms)) {
    if (h.opening.sill >= BASEBOARD_CM) continue; // вікно вище плінтуса
    if (h.from > from) pieces.push([from, h.from]);
    from = Math.max(from, h.to);
  }
  if (length > from) pieces.push([from, length]);
  return pieces.filter(([a, b]) => b - a > 1);
}

/** Плінтус уздовж стіни; без матеріалу його немає. */
function Baseboard({
  room,
  edge,
  openings,
  rooms,
}: {
  room: Room;
  edge: number;
  openings: Opening[];
  rooms: Room[];
}) {
  const pieces = useMemo(
    () => baseboardPieces(room, edge, openings, rooms),
    [room, edge, openings, rooms],
  );
  if (!room.surfaces.baseboard.materialId) return null;
  const e = edgeOf(room.points, edge);
  const yaw = rotationToYaw((Math.atan2(e.ty, e.tx) * 180) / Math.PI);
  return pieces.map(([a, b]) => {
    const mid = (a + b) / 2;
    const [x, z] = toWorld(e.a.x + e.tx * mid, e.a.y + e.ty * mid);
    return (
      <group key={a} position={[x, 0, z]} rotation={[0, yaw, 0]}>
        {/* Локальна +z дивиться в кімнату, задня грань лежить на стіні. */}
        <mesh
          position={[0, BOARD_H / 2, BOARD_D / 2]}
          raycast={raycastIfVisible}
          onClick={surfaceClick(room.id, "baseboard")}
        >
          <boxGeometry args={[(b - a) / 100, BOARD_H, BOARD_D]} />
          <SurfaceMaterialView room={room} surface="baseboard" />
        </mesh>
      </group>
    );
  });
}

const TILE_D = 0.008; // товщина плитки з клеєм, м

/** Прямокутники плитки на стіні: [від, до] уздовж стіни й [низ, верх] по висоті, см. */
function tilePieces(
  length: number,
  holes: { from: number; to: number; bottom: number; top: number }[],
  band: { from: number; to: number },
) {
  const rects: [number, number, number, number][] = [];
  const add = (a: number, b: number, lo: number, hi: number) => {
    if (b - a > 1 && hi - lo > 1) rects.push([a, b, lo, hi]);
  };
  let from = 0;
  for (const h of [...holes].sort((p, q) => p.from - q.from)) {
    const a = Math.max(from, h.from);
    add(from, a, band.from, band.to);
    const b = Math.min(length, h.to);
    add(a, b, band.from, Math.min(band.to, h.bottom));
    add(a, b, Math.max(band.from, h.top), band.to);
    from = Math.max(from, b);
  }
  add(from, length, band.from, band.to);
  return rects;
}

/** Плитка смугою по висоті на вибраних стінах. */
function TileBand({
  room,
  edge,
  openings,
  rooms,
}: {
  room: Room;
  edge: number;
  openings: Opening[];
  rooms: Room[];
}) {
  const work = room.surfaces.tile;
  const on =
    !!work.materialId && (work.walls === null || work.walls.includes(edge));
  const pieces = useMemo(() => {
    if (!on) return [];
    const top = room.height * 100;
    const band = work.band ?? TILE_BAND;
    const holes = holesIn(room, edge, openings, rooms).map((h) => ({
      from: h.from,
      to: h.to,
      bottom: h.opening.sill,
      top: h.opening.sill + h.opening.height,
    }));
    return tilePieces(edgeOf(room.points, edge).length, holes, {
      from: Math.min(band.from, top),
      to: Math.min(band.to, top),
    });
  }, [on, room, edge, openings, rooms, work.band]);
  if (!pieces.length) return null;
  const e = edgeOf(room.points, edge);
  const yaw = rotationToYaw((Math.atan2(e.ty, e.tx) * 180) / Math.PI);
  return pieces.map(([a, b, lo, hi]) => {
    const mid = (a + b) / 2;
    const [x, z] = toWorld(e.a.x + e.tx * mid, e.a.y + e.ty * mid);
    return (
      <group key={`${a}:${lo}`} position={[x, (lo + hi) / 200, z]} rotation={[0, yaw, 0]}>
        <mesh
          position={[0, 0, TILE_D / 2]}
          receiveShadow
          raycast={raycastIfVisible}
          onClick={surfaceClick(room.id, "tile", edge)}
        >
          <boxGeometry args={[(b - a) / 100, (hi - lo) / 100, TILE_D]} />
          <SurfaceMaterialView room={room} surface="tile" />
        </mesh>
      </group>
    );
  });
}

function WallItem({
  room,
  edge,
  onPick,
}: {
  room: Room;
  edge: number;
  onPick: (id: string) => void;
}) {
  const rooms = useRoomStore((s) => s.rooms);
  const openings = useRoomStore((s) => s.openings);
  const selectedId = useRoomStore((s) => s.selectedId);
  // Під дахом будинок видно ззовні, тож стіни не ховаємо.
  const showAll = useRoomStore(
    (s) => s.showAllWalls || s.walking || (s.showRoof && s.roof !== null),
  );
  const chosen = useRoomStore(
    (s) =>
      s.part?.kind === "wall" &&
      s.part.roomId === room.id &&
      s.part.index === edge,
  );
  const severity = useSeverity();
  const group = useRef<THREE.Group>(null);
  const geometry = useMemo(
    () => wallGeometry(room, edge, openings, rooms),
    [room, edge, openings, rooms],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Стіни між камерою та кімнатою ховаємо, щоб було видно інтер'єр.
  const e = useMemo(() => edgeOf(room.points, edge), [room.points, edge]);
  useFrame(({ camera }) => {
    if (group.current)
      group.current.visible = showAll || wallFacesCamera(e, camera.position);
  });

  return (
    <>
    <ShadowCaster geometry={geometry} />
    <group ref={group}>
      <mesh
        geometry={geometry}
        receiveShadow
        raycast={raycastIfVisible}
        onClick={surfaceClick(room.id, "wall", edge)}
      >
        <SurfaceMaterialView room={room} surface="wall" chosen={chosen} />
      </mesh>
      <Baseboard room={room} edge={edge} openings={openings} rooms={rooms} />
      <TileBand room={room} edge={edge} openings={openings} rooms={rooms} />
      {openings
        .filter((o) => o.roomId === room.id && o.edge === edge)
        .map((o) => (
          <OpeningItem
            key={o.id}
            o={o}
            rooms={rooms}
            severity={severity.get(o.id)}
            selected={o.id === selectedId}
            onPick={onPick}
          />
        ))}
    </group>
    </>
  );
}

function RoomItem({
  room,
  onPick,
}: {
  room: Room;
  onPick: (id: string) => void;
}) {
  const H = room.height;
  const ceiling = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    if (ceiling.current) ceiling.current.visible = camera.position.y < H;
  });
  return (
    <group>
      <FlatSurface room={room} surface="floor" />
      {room.points.map((_, edge) => (
        <WallItem key={edge} room={room} edge={edge} onPick={onPick} />
      ))}
      <FlatSurface room={room} surface="ceiling" ref={ceiling} />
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
  severity?: Severity;
  selected: boolean;
  onPick: (id: string) => void;
  gizmoRef: React.RefObject<Gizmo | null>;
}

const SceneItem = memo(function SceneItem({
  o,
  severity,
  selected,
  onPick,
  gizmoRef,
}: ObjectProps) {
  const [group, setGroup] = useState<THREE.Group | null>(null);
  // Завантажена модель прийшла — малюємо її замість коробки.
  const invalidate = useThree((s) => s.invalidate);
  const version = useModelVersion((s) => s.version);
  useEffect(() => invalidate(), [version, invalidate]);
  const tool = useRoomStore((s) => s.tool);
  const dragObject = useRoomStore((s) => s.dragObject);
  const rotateObject = useRoomStore((s) => s.rotateObject);
  const orbit = useThree((s) => s.controls) as Orbit | null;
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const camera = useThree((s) => s.camera);
  const [wx, wz] = toWorld(o.x, o.y);
  const lift = (o.elevation ?? 0) / 100;
  const onWall = isWallItem(o.itemId);
  const lamp = lampOf(o.itemId, o.width / 100, o.depth / 100, o.height / 100);
  const rooms = useRoomStore((s) => s.rooms);
  const showAll = useRoomStore((s) => s.showAllWalls || s.walking);
  // Стіна, на якій висить річ: сховали стіну — ховаємо й річ.
  const wall = useMemo(() => {
    if (!onWall) return null;
    const place = nearestWall(o, rooms);
    const room = rooms.find((r) => r.id === place.roomId)!;
    return edgeOf(room.points, place.edge);
  }, [onWall, o, rooms]);
  useFrame(() => {
    if (group && wall)
      group.visible = showAll || wallFacesCamera(wall, camera.position);
  });

  // Настінний об'єкт ведемо по стінах, інші — по підлозі.
  const wallPoint = (e: ThreeEvent<PointerEvent>) => {
    const { rooms, showAllWalls } = useRoomStore.getState();
    const hit = rayToWall(e.ray, rooms, camera, showAllWalls);
    return hit && wallAnchor(hit, rooms);
  };

  // Вибраний об'єкт можна тягнути по підлозі безпосередньо.
  const floorPoint = (e: ThreeEvent<PointerEvent>) => {
    const p = e.ray.intersectPlane(FLOOR, new THREE.Vector3());
    return p && toPlan(p.x, p.z);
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
      const p = toPlan(group.position.x, group.position.z);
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
    const [nx, nz] = toWorld(now.x, now.y);
    group.position.set(nx, (now.elevation ?? 0) / 100, nz);
    group.rotation.set(0, rotationToYaw(now.rotation), 0);
  };

  return (
    <>
      <group
        ref={setGroup}
        position={[wx, lift, wz]}
        rotation={[0, rotationToYaw(o.rotation), 0]}
      >
        <mesh
          geometry={furnitureGeometry(o.itemId, o.width, o.depth, o.height)}
          dispose={null}
          castShadow={!lamp} // світло всередині лампи не має затуляти саме себе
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
            const p = onWall ? wallPoint(e) : floorPoint(e);
            if (!p) return;
            e.stopPropagation();
            (e.target as Element).setPointerCapture(e.pointerId);
            beginAction();
            grab.current = { dx: o.x - p.x, dy: o.y - p.y };
            enableOrbit(orbit, false);
          }}
          onPointerMove={(e) => {
            if (!grab.current) return;
            const p = onWall ? wallPoint(e) : floorPoint(e);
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
        {lamp && (
          <mesh
            position={lamp.shade.at}
            scale={lamp.shade.size.map((v) => v * 1.02) as [number, number, number]}
            material={LAMP_GLOW}
            raycast={noRaycast}
          >
            <cylinderGeometry args={[0.5, 0.5, 1, 24]} />
          </mesh>
        )}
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

/** Центр і розмір усього плану, м. */
function planSize(rooms: Room[]) {
  const b = boundsOf(rooms.flatMap((r) => r.points));
  const height = Math.max(...rooms.map((r) => r.height));
  return {
    x: b.cx / 100,
    z: b.cy / 100,
    height,
    size: Math.max(b.width / 100, b.height / 100, height),
    many: rooms.length > 1,
  };
}
type PlanSize = ReturnType<typeof planSize>;

function CameraRig({
  controls,
  plan,
  walking,
}: {
  controls: React.RefObject<Orbit | null>;
  plan: PlanSize;
  walking: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    // Після прогулянки повертаємося до огляду всього плану.
    if (walking) return;
    homeView(camera, controls.current, plan);
    invalidate();
  }, [camera, controls, invalidate, plan, walking]);
  return null;
}

function homeView(
  camera: THREE.Camera,
  orbit: Orbit | null,
  { x, z, height, size, many }: PlanSize,
) {
  // Кілька кімнат показуємо крутіше, щоб стіни не закривали одна одну.
  camera.position.set(
    x + size * (many ? 0.35 : 0.55),
    size * (many ? 1.5 : 1.05),
    z + size * (many ? 1.05 : 1.55),
  );
  if (!orbit) return;
  orbit.target.set(x, height * 0.3, z);
  orbit.update();
}

export default function Room3DScene() {
  const rooms = useRoomStore((s) => s.rooms);
  const objects = useRoomStore((s) => s.objects);
  const selectedId = useRoomStore((s) => s.selectedId);
  const select = useRoomStore((s) => s.select);
  const severity = useSeverity();
  const viewOnly = useSync((s) => s.viewOnly);
  const walking = useRoomStore((s) => s.walking);
  const setWalking = useRoomStore((s) => s.setWalking);
  const orbit = useRef<Orbit>(null);
  // Закрили редактор — прогулянка не має пережити його.
  useEffect(() => () => setWalking(false), [setWalking]);
  const gizmo = useRef<Gizmo>(null);
  // Камеру повертаємо, лише коли змінилися самі розміри плану.
  const key = JSON.stringify(planSize(rooms));
  const plan = useMemo(() => JSON.parse(key) as PlanSize, [key]);

  // Клік по ручці gizmo не повинен вибирати те, що за нею.
  const onGizmo = () =>
    Boolean((gizmo.current as unknown as { axis?: string | null })?.axis);
  const pick = useCallback(
    (id: string) => {
      if (!viewOnly && !walking && !onGizmo()) select(id);
    },
    [select, viewOnly, walking],
  );

  const addItem = useRoomStore((s) => s.addItem);
  const onDrop = (e: React.DragEvent) => {
    const item = droppedItem(e);
    const camera = orbit.current?.object;
    if (viewOnly || !item || !camera) return;
    e.preventDefault();
    const ray = pointerRay(e, e.currentTarget, camera);
    if (isOpeningCategory(item.category)) {
      const { showAllWalls } = useRoomStore.getState();
      const hit = rayToWall(ray, rooms, camera, showAllWalls);
      if (hit) {
        // Трохи в кімнату, щоб не сплутати зі стіною сусідньої.
        const a = wallAnchor(hit, rooms);
        const e = edgeOf(
          rooms.find((r) => r.id === hit.roomId)!.points,
          hit.edge,
        );
        addItem(item, { x: a.x + e.nx, y: a.y + e.ny });
        return;
      }
    }
    const p = ray.intersectPlane(FLOOR, new THREE.Vector3());
    if (p) addItem(item, toPlan(p.x, p.z));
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
        shadows="soft"
        dpr={[1, 2]}
        frameloop="demand"
        onDragOver={allowItemDrop}
        onDrop={onDrop}
        onPointerMissed={() => {
          if (!onGizmo()) select(null);
        }}
      >
        <color attach="background" args={["#ecedf5"]} />
        <SceneLights />
        <LowerFloors />
        <RoofView />
        {rooms.map((r) => (
          <RoomItem key={r.id} room={r} onPick={pick} />
        ))}
        {objects.map((o) => (
          <SceneItem
            key={o.id}
            o={o}
            severity={severity.get(o.id)}
            selected={o.id === selectedId}
            onPick={pick}
            gizmoRef={gizmo}
          />
        ))}
        {walking ? (
          <WalkControls />
        ) : (
          <OrbitControls
            ref={orbit}
            makeDefault
            enableDamping={false}
            maxPolarAngle={Math.PI / 2.02}
            minDistance={0.8}
            maxDistance={plan.size * 4}
          />
        )}
        <CameraRig controls={orbit} plan={plan} walking={walking} />
        <SnapshotSource />
      </Canvas>

      {walking && (
        <div
          role="status"
          className={`absolute ${viewOnly ? "bottom-3" : "bottom-20"} left-1/2 -translate-x-1/2 z-10 flex items-center gap-3 rounded-panel border border-line bg-surface/95 py-1.5 pl-3 pr-1.5 text-[13px] shadow-lg`}
        >
          <Footprints size={16} className="shrink-0 text-accent" />
          <span>
            <b>W A S D</b> або стрілки — іти, тягніть мишею — роззиратися
          </span>
          <IconButton label="Вийти з прогулянки (Esc)" onClick={() => setWalking(false)}>
            <X size={18} />
          </IconButton>
        </div>
      )}

      <div
        role="group"
        aria-label="Прогулянка й знімок"
        className={`absolute ${viewOnly ? "bottom-34" : "bottom-51"} right-12 flex flex-col gap-1 rounded-panel border border-line bg-surface/95 p-1 shadow-lg`}
      >
        <IconButton
          label={walking ? "Вийти з прогулянки (Esc)" : "Прогулянка від першої особи"}
          active={walking}
          onClick={() => setWalking(!walking)}
        >
          <Footprints size={18} />
        </IconButton>
        <IconButton label="Зберегти знімок 3D (PNG)" onClick={downloadSnapshot}>
          <Camera size={18} />
        </IconButton>
      </div>

      {!walking && (
      <div
        role="group"
        aria-label="Камера"
        className={`absolute ${viewOnly ? "bottom-3 right-3" : "bottom-20 right-4"} size-28 rounded-full bg-surface/95 border border-line shadow-lg grid grid-cols-3 grid-rows-3 place-items-center p-1`}
      >
        <IconButton className="col-start-2 size-8!" label="Камера вище" onClick={() => orbitBy(0, -0.2)}>
          <ChevronUp size={18} />
        </IconButton>
        <IconButton className="col-start-1 row-start-2 size-8!" label="Повернути камеру ліворуч" onClick={() => orbitBy(-Math.PI / 8, 0)}>
          <ChevronLeft size={18} />
        </IconButton>
        <IconButton
          className="col-start-2 row-start-2 size-8!"
          label="Показати все"
          onClick={() => {
            const c = orbit.current;
            if (c) homeView(c.object, c, plan);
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
      )}
    </>
  );
}
