import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { beginAction, endAction } from "../store/history";
import { archOf, modelOf } from "../store/catalog";
import { activeRoom, useRoomStore } from "../store/roomStore";
import type { Room } from "../store/roomStore";
import { Button, Field, IconButton, Modal } from "../ui";
import { num2 } from "./format";
import { allowItemDrop, droppedItem } from "./dnd";
import { SEVERITY_COLOR, useSeverity } from "./useIssues";
import {
  halfExtents,
  isDoubleDoor,
  nearestWall,
  roomArea,
  roomAt,
  toGrid,
  wallAnchor,
} from "./geometry";
import type { Opening, Point, SceneObject } from "./geometry";
import {
  boundsOf,
  contains,
  edgesOf,
  innerPoint,
  nearestOnWalls,
  outline,
} from "./polygon";
import {
  moveCorner,
  moveRoom,
  moveWall,
  snapCorner,
  snapRoom,
  snapWall,
  splitWall,
} from "./roomEdit";
import type { Layout } from "./roomEdit";
import { closesDraft, snapDrawPoint } from "./drawWalls";
import { calibrate } from "./underlay";

/** Справжня довжина відрізка, який провели по підкладці. */
function CalibrateDialog({
  drawn,
  onApply,
  onClose,
}: {
  drawn: number;
  onApply: (cm: number) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState("");
  const cm = Number(value.replace(",", "."));
  const valid = cm >= 10 && cm <= 100_000;
  return (
    <Modal title="Масштаб підкладки" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onApply(cm);
        }}
      >
        <p className="mb-3 text-[13px] text-ink-2">
          Зараз відрізок має {num2(drawn / 100)} м. Скільки він насправді? Візьміть
          розмір, підписаний на плані, наприклад довжину стіни.
        </p>
        <Field
          label="Справжня довжина"
          unit="см"
          value={value}
          onChange={setValue}
          error={value && !valid ? "Від 10 до 100 000 см" : undefined}
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={onClose}>Скасувати</Button>
          <Button type="submit" variant="primary" disabled={!valid}>
            Застосувати
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Підказка й кнопки, поки малюють: щоб було видно, як закінчити. */
function DrawPanel({ onDone }: { onDone: () => void }) {
  const count = useRoomStore((s) => s.draft.length);
  const finishDraw = useRoomStore((s) => s.finishDraw);
  const undoPoint = useRoomStore((s) => s.undoPoint);
  const setTool = useRoomStore((s) => s.setTool);
  const hint =
    count === 0
      ? "Клацніть, де почати. Дві точки — одна стіна, що ділить кімнату; три й більше кутів — нова кімната."
      : count === 1
      ? "Клацніть другий кінець стіни або наступний кут кімнати."
      : count === 2
      ? "«Готово» — провести одну стіну. Або клацайте далі кути кімнати."
      : "Замкніть кімнату кліком по першому куту або натисніть «Готово».";
  return (
    <div
      role="toolbar"
      aria-label="Малювання стін"
      className="absolute top-9 right-3 z-10 w-[min(360px,calc(100%-60px))] rounded-panel border border-line bg-surface/95 p-2.5 shadow-lg"
    >
      <p className="mb-2 text-[12px] leading-snug text-ink-2">{hint}</p>
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="primary"
          className="h-8"
          disabled={count < 2}
          onClick={() => {
            if (finishDraw()) onDone();
          }}
        >
          Готово
        </Button>
        <Button className="h-8" disabled={count === 0} onClick={undoPoint}>
          Прибрати кут
        </Button>
        <Button className="h-8" onClick={() => setTool("select")}>
          {count ? "Скасувати" : "Вийти"}
        </Button>
      </div>
      <p className="mt-2 text-[11px] text-ink-2">
        Enter чи права кнопка — готово, Backspace — прибрати кут, Esc — вийти,
        Shift — без прилипання.
      </p>
    </div>
  );
}

/** Кімната, яку малюють: кути, стіни з довжинами й стіна до вказівника. */
function DraftLayer({ hover, scale }: { hover: Point | null; scale: number }) {
  const draft = useRoomStore((s) => s.draft);
  if (!draft.length && !hover) return null;
  const pts = hover ? [...draft, hover] : draft;
  const closing = hover !== null && closesDraft(hover, draft);
  const px = (n: number) => n / scale;
  return (
    <g pointerEvents="none">
      {draft.length >= 2 && (
        <polygon
          points={draft.map((p) => `${p.x},${p.y}`).join(" ")}
          fill={ACCENT}
          fillOpacity={closing ? 0.14 : 0.06}
          stroke="none"
        />
      )}
      <polyline
        points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
        fill="none"
        stroke={ACCENT}
        strokeWidth={px(3)}
        strokeLinejoin="round"
      />
      {pts.slice(1).map((b, i) => {
        const a = pts[i];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 1) return null;
        return (
          <text
            key={i}
            x={(a.x + b.x) / 2}
            y={(a.y + b.y) / 2 - px(6)}
            fontSize={px(12)}
            fontWeight={600}
            textAnchor="middle"
            fill={ACCENT}
            stroke="#fff"
            strokeWidth={px(3)}
            paintOrder="stroke"
          >
            {num2(len / 100)} м
          </text>
        );
      })}
      {draft.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={px(i === 0 && closing ? 9 : 5)}
          fill={i === 0 ? ACCENT : "#fff"}
          stroke={ACCENT}
          strokeWidth={px(2)}
        />
      ))}
      {hover && !closing && (
        <circle cx={hover.x} cy={hover.y} r={px(4)} fill={ACCENT} />
      )}
    </g>
  );
}

const WALL = 12; // товщина стіни на плані, см (так само в drawings/PlanSheet)
const RULER = 24; // товщина лінійки, px
const MARGIN = 90; // місце навколо кімнати для розмірів, см
const INK = "#1d2030";
const MUTED = "#565b70";
const ACCENT = "#4f6bed";

interface View {
  cx: number; // центр видимої області, см
  cy: number;
  scale: number; // px на см
}

/** Умовне позначення об'єкта; локальні координати від центра, см. */
export const Symbol2D = memo(function Symbol2D({ o }: { o: SceneObject }) {
  const { width: w, depth: d } = o;
  const base = { vectorEffect: "non-scaling-stroke" as const };
  switch (modelOf(o.itemId)) {
    case "sofa":
    case "armchair": {
      const arm = Math.min(16, w * 0.16);
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={6} {...base} />
          <rect x={-w / 2 + arm} y={-d / 2 + d * 0.24} width={w - arm * 2} height={d * 0.76} rx={4} {...base} />
        </>
      );
    }
    case "bed":
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={4} {...base} />
          {[-1, 1].map((s) => (
            <rect key={s} x={s * w * 0.23 - w * 0.18} y={-d * 0.44} width={w * 0.36} height={d * 0.17} rx={5} {...base} />
          ))}
          <line x1={-w / 2} x2={w / 2} y1={-d * 0.1} y2={-d * 0.1} {...base} />
        </>
      );
    case "plant":
    case "floor-lamp":
      return (
        <>
          <ellipse rx={w / 2} ry={d / 2} {...base} />
          <ellipse rx={w / 5} ry={d / 5} {...base} />
        </>
      );
    case "ceiling-lamp":
    case "wall-lamp": {
      // Умовне позначення світильника: коло з хрестом.
      const r = Math.min(w, d) / 2;
      const k = r * 0.7;
      return (
        <>
          <circle r={r} {...base} />
          <line x1={-k} y1={-k} x2={k} y2={k} {...base} />
          <line x1={-k} y1={k} x2={k} y2={-k} {...base} />
        </>
      );
    }
    case "socket":
    case "socket-double":
      // Розетка: півколо з рисками, подвійна — дві риски.
      return (
        <>
          <path d="M-7 0A7 7 0 0 1 7 0Z" {...base} />
          <line x1={-9} y1={0} x2={9} y2={0} {...base} />
          {(modelOf(o.itemId) === "socket-double" ? [-3, 3] : [0]).map((x) => (
            <line key={x} x1={x} y1={-7} x2={x} y2={-11} {...base} />
          ))}
        </>
      );
    case "switch":
      // Вимикач: коло з навскісною рискою.
      return (
        <>
          <circle r={5} {...base} />
          <line x1={3.5} y1={-3.5} x2={10} y2={-10} {...base} />
          <line x1={10} y1={-10} x2={13} y2={-7} {...base} />
        </>
      );
    case "chair":
    case "bar-stool":
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={5} {...base} />
          <line x1={-w / 2} x2={w / 2} y1={-d / 2 + d * 0.15} y2={-d / 2 + d * 0.15} {...base} />
        </>
      );
    case "bathtub":
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={3} {...base} />
          <rect x={-w / 2 + 6} y={-d / 2 + 6} width={w - 12} height={d - 12} rx={Math.min(18, d / 3)} {...base} />
          <circle cx={-w / 2 + 14} cy={0} r={2.5} {...base} />
        </>
      );
    case "shower":
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} {...base} />
          <line x1={-w / 2} y1={-d / 2} x2={w / 2} y2={d / 2} {...base} />
          <line x1={-w / 2} y1={d / 2} x2={w / 2} y2={-d / 2} {...base} />
        </>
      );
    case "toilet":
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d * 0.25} rx={2} {...base} />
          <ellipse cx={0} cy={d * 0.15} rx={w * 0.4} ry={d * 0.33} {...base} />
        </>
      );
    case "kitchen-sink":
    case "washbasin":
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} {...base} />
          <rect x={-w * 0.3} y={-d * 0.22} width={w * 0.6} height={d * 0.55} rx={6} {...base} />
          <circle cx={0} cy={-d * 0.35} r={2} {...base} />
        </>
      );
    case "stove":
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} {...base} />
          {[-1, 1].flatMap((sx) =>
            [-1, 1].map((sy) => (
              <circle key={`${sx}${sy}`} cx={sx * w * 0.22} cy={sy * d * 0.22} r={w * 0.13} {...base} />
            )),
          )}
        </>
      );
    case "washer":
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} {...base} />
          <line x1={-w / 2} x2={w / 2} y1={d / 2 - 4} y2={d / 2 - 4} {...base} />
        </>
      );
    case "boiler":
      return <circle r={Math.min(w, d) / 2} {...base} />;
    case "kitchen-wall":
      return <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={1} strokeDasharray="5 3" {...base} />;
    case "rug":
      return (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} strokeDasharray="4 3" {...base} />
      );
    default:
      return <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} {...base} />;
  }
});

/** Двері, вікно чи отвір; локальна +Y дивиться в кімнату, стіна — у бік −Y. */
export function OpeningSymbol({ o }: { o: Opening }) {
  const w = o.width;
  const base = { vectorEffect: "non-scaling-stroke" as const };
  const leaf = (hinge: number, length: number) => (
    <g key={hinge} fill="none">
      <line x1={hinge} y1={0} x2={hinge} y2={length} {...base} />
      <path
        d={`M${hinge} ${length}A${length} ${length} 0 0 ${hinge < 0 ? 0 : 1} ${
          hinge < 0 ? hinge + length : hinge - length
        } 0`}
        strokeDasharray="4 3"
        {...base}
      />
    </g>
  );
  return (
    <>
      <rect x={-w / 2} y={-WALL - 0.5} width={w} height={WALL + 1} {...base} />
      {o.kind === "window" ? (
        <line x1={-w / 2} x2={w / 2} y1={-WALL / 2} y2={-WALL / 2} {...base} />
      ) : o.kind === "opening" ? (
        // Прохід — просто розрив стіни; отвір над підлогою чи арка — штрихом.
        (o.sill > 0 || archOf(o.itemId) !== "flat") && (
          <line
            x1={-w / 2}
            x2={w / 2}
            y1={-WALL / 2}
            y2={-WALL / 2}
            strokeDasharray="4 3"
            {...base}
          />
        )
      ) : isDoubleDoor(w) ? (
        [leaf(-w / 2, w / 2), leaf(w / 2, w / 2)]
      ) : (
        leaf(o.flip ? w / 2 : -w / 2, w)
      )}
    </>
  );
}

type Grab = (id: string, e: ReactPointerEvent) => void;
type GrabWall = (roomId: string, index: number, e: ReactPointerEvent) => void;

const path = (pts: Point[]) =>
  `M${pts.map((p) => `${p.x} ${p.y}`).join("L")}Z`;

/** Стіни; активну кімнату малюємо останньою, щоб спільна стіна була її. */
function Walls({ onGrab }: { onGrab?: GrabWall }) {
  const rooms = useRoomStore((s) => s.rooms);
  const active = useRoomStore(activeRoom);
  const part = useRoomStore((s) => s.part);
  const ordered = [...rooms.filter((r) => r !== active), active];
  return ordered.map((room) => (
    <g key={room.id}>
      <path
        fillRule="evenodd"
        fill={INK}
        d={path(outline(room.points, WALL)) + path(room.points)}
        pointerEvents="none"
      />
      {onGrab &&
        edgesOf(room.points).map((e, i) => {
          const chosen =
            part?.kind === "wall" && part.roomId === room.id && part.index === i;
          const dx = (-e.nx * WALL) / 2;
          const dy = (-e.ny * WALL) / 2;
          return (
            <line
              key={i}
              x1={e.a.x + dx}
              y1={e.a.y + dy}
              x2={e.b.x + dx}
              y2={e.b.y + dy}
              stroke={chosen ? ACCENT : "transparent"}
              strokeWidth={WALL}
              style={{
                cursor:
                  Math.abs(e.nx) > 0.7 ? "ew-resize" : "ns-resize",
              }}
              onPointerDown={(ev) => onGrab(room.id, i, ev)}
            />
          );
        })}
    </g>
  ));
}

/** Контур поверху нижче: по ньому зручно ставити стіни нового поверху. */
function FloorBelow({ scale }: { scale: number }) {
  const rooms = useRoomStore((s) => {
    const at = s.floors.findIndex((f) => f.id === s.activeFloorId);
    return at > 0 ? s.others[s.floors[at - 1].id]?.rooms : undefined;
  });
  if (!rooms) return null;
  return (
    <g pointerEvents="none" fill="none" stroke="#a6abc0" strokeWidth={1.5 / scale}>
      {rooms.map((r) => (
        <path key={r.id} d={path(r.points)} strokeDasharray={`${6 / scale} ${4 / scale}`} />
      ))}
    </g>
  );
}

function RoomAndObjects({
  onGrab,
  onGrabWall,
}: {
  onGrab?: Grab;
  onGrabWall?: GrabWall;
}) {
  const rooms = useRoomStore((s) => s.rooms);
  const objects = useRoomStore((s) => s.objects);
  const selectedId = useRoomStore((s) => s.selectedId);
  const openings = useRoomStore((s) => s.openings);
  const severity = useSeverity();
  // Килими лежать під рештою об'єктів.
  const ordered = [...objects].sort(
    (a, b) => Number(modelOf(b.itemId) === "rug") - Number(modelOf(a.itemId) === "rug"),
  );
  return (
    <>
      <Walls onGrab={onGrabWall} />
      {openings.map((o) => {
        const a = wallAnchor(o, rooms);
        const sel = o.id === selectedId;
        const bad = severity.get(o.id);
        return (
          <g
            key={o.id}
            transform={`translate(${a.x} ${a.y}) rotate(${a.rotation})`}
            fill={sel ? "#efedfd" : "#fff"}
            stroke={bad ? SEVERITY_COLOR[bad] : sel ? ACCENT : INK}
            strokeWidth={sel || bad ? 2 : 1.2}
            style={onGrab && { cursor: "move" }}
            onPointerDown={onGrab && ((e) => onGrab(o.id, e))}
          >
            <OpeningSymbol o={o} />
          </g>
        );
      })}
      {ordered.map((o) => {
        const sel = o.id === selectedId;
        const bad = severity.get(o.id);
        return (
          <g
            key={o.id}
            transform={`translate(${o.x} ${o.y}) rotate(${o.rotation})`}
            fill={sel ? "#efedfd" : "#f7f7fb"}
            stroke={bad ? SEVERITY_COLOR[bad] : sel ? ACCENT : "#6f7488"}
            strokeWidth={sel || bad ? 2 : 1.2}
            style={onGrab && { cursor: "move" }}
            onPointerDown={onGrab && ((e) => onGrab(o.id, e))}
          >
            <Symbol2D o={o} />
          </g>
        );
      })}
    </>
  );
}

export function MiniPlan({ onOpen }: { onOpen: () => void }) {
  const rooms = useRoomStore((s) => s.rooms);
  const b = boundsOf(rooms.flatMap((r) => r.points));
  const pad = WALL + 6;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="absolute top-3 right-3 z-10 w-40 p-2.5 text-left rounded-panel bg-surface/95 border border-line shadow-lg hover:border-accent-line"
    >
      <span className="block mb-1.5 text-[12px] font-medium">2D-план</span>
      <svg
        className="block w-full h-24"
        viewBox={`${b.minX - pad} ${b.minY - pad} ${b.width + pad * 2} ${b.height + pad * 2}`}
      >
        <RoomAndObjects />
      </svg>
    </button>
  );
}

/** Розмірна лінія з підписом. */
export function Dimension({
  x1,
  y1,
  x2,
  y2,
  text,
  scale,
  color = MUTED,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  text: string;
  scale: number;
  color?: string;
}) {
  const px = 1 / scale;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = (-(y2 - y1) / len) * 6 * px;
  const ny = ((x2 - x1) / len) * 6 * px;
  let angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  if (angle > 90 || angle <= -90) angle += 180;
  const tw = (text.length * 7 + 12) * px;
  return (
    <g stroke={color} strokeWidth={1.2 * px} pointerEvents="none">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <line x1={x1 - nx} y1={y1 - ny} x2={x1 + nx} y2={y1 + ny} />
      <line x1={x2 - nx} y1={y2 - ny} x2={x2 + nx} y2={y2 + ny} />
      <g transform={`translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${angle})`}>
        <rect x={-tw / 2} y={-9 * px} width={tw} height={18 * px} rx={4 * px} fill="#fff" stroke="none" />
        <text
          fill={color}
          stroke="none"
          fontSize={12 * px}
          fontWeight={600}
          textAnchor="middle"
          dominantBaseline="central"
        >
          {text}
        </text>
      </g>
    </g>
  );
}

const STEPS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

function Ruler({
  axis,
  size,
  toPx,
  toCm,
  scale,
}: {
  axis: "x" | "y";
  size: number;
  toPx: (cm: number) => number;
  toCm: (px: number) => number;
  scale: number;
}) {
  const step = STEPS.find((s) => s * scale >= 55) ?? 5000;
  const ticks: number[] = [];
  for (let v = Math.ceil(toCm(RULER) / step) * step; v <= toCm(size); v += step)
    ticks.push(v);
  const x = axis === "x";
  return (
    <g pointerEvents="none">
      <rect width={x ? size : RULER} height={x ? RULER : size} fill="#fff" />
      <line
        x1={x ? 0 : RULER}
        y1={x ? RULER : 0}
        x2={x ? size : RULER}
        y2={x ? RULER : size}
        stroke="#e6e7ef"
      />
      {ticks.map((v) => {
        const p = toPx(v);
        const label = ((v || 0) / 100).toLocaleString("uk-UA");
        return x ? (
          <g key={v}>
            <line x1={p} x2={p} y1={17} y2={RULER} stroke={MUTED} />
            <text x={p} y={13} fontSize={10} fill={MUTED} textAnchor="middle">
              {label}
            </text>
          </g>
        ) : (
          <g key={v}>
            <line x1={17} x2={RULER} y1={p} y2={p} stroke={MUTED} />
            <text
              transform={`translate(13 ${p}) rotate(-90)`}
              fontSize={10}
              fill={MUTED}
              textAnchor="middle"
            >
              {label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Розміри стін активної кімнати: зовні, а біля сусідньої кімнати — всередині. */
function WallSizes({ scale }: { scale: number }) {
  const room = useRoomStore(activeRoom);
  const rooms = useRoomStore((s) => s.rooms);
  const off = WALL + 22 / scale;
  const inner = 14 / scale;
  return edgesOf(room.points).map((e, i) => {
    const mx = (e.a.x + e.b.x) / 2;
    const my = (e.a.y + e.b.y) / 2;
    const busy = rooms.some((r) =>
      contains(r.points, { x: mx - e.nx * off, y: my - e.ny * off }),
    );
    const d = busy ? inner : -off;
    return (
      <Dimension
        key={i}
        x1={e.a.x + e.nx * d}
        y1={e.a.y + e.ny * d}
        x2={e.b.x + e.nx * d}
        y2={e.b.y + e.ny * d}
        text={`${i + 1}: ${num2(e.length / 100)} м`}
        scale={scale}
      />
    );
  });
}

/** Назва й площа кімнати; за підпис кімнату можна перетягнути. */
function RoomLabel({
  room,
  active,
  scale,
  onGrab,
}: {
  room: Room;
  active: boolean;
  scale: number;
  onGrab?: (room: Room, e: ReactPointerEvent) => void;
}) {
  const area = `${num2(roomArea(room))} м²`;
  const px = 1 / scale;
  const w = (Math.max(room.name.length, area.length) * 7 + 14) * px;
  // Підпис обходить меблі, щоб не заважав їх брати.
  const objects = useRoomStore((s) => s.objects);
  const p = useMemo(
    () =>
      innerPoint(room.points, (q) =>
        objects.every((o) => {
          const { hx, hy } = halfExtents(o);
          return (
            modelOf(o.itemId) === "rug" ||
            Math.abs(o.x - q.x) > hx + w / 2 ||
            Math.abs(o.y - q.y) > hy + 18 / scale
          );
        }),
      ),
    [room.points, objects, w, scale],
  );
  return (
    <g
      transform={`translate(${p.x} ${p.y})`}
      fontSize={12 * px}
      textAnchor="middle"
      fill={active ? ACCENT : MUTED}
      style={onGrab && { cursor: "move" }}
      onPointerDown={onGrab && ((e) => onGrab(room, e))}
    >
      <title>Потягніть, щоб пересунути кімнату</title>
      <rect x={-w / 2} y={-17 * px} width={w} height={35 * px} rx={5 * px} fill="#fff" fillOpacity={0.8} />
      <text y={-3 * px} fontWeight={600}>
        {room.name}
      </text>
      <text y={12 * px}>{area}</text>
    </g>
  );
}

export default function Plan2D() {
  const rooms = useRoomStore((s) => s.rooms);
  const active = useRoomStore(activeRoom);
  const part = useRoomStore((s) => s.part);
  const selectPart = useRoomStore((s) => s.selectPart);
  const setActiveRoom = useRoomStore((s) => s.setActiveRoom);
  const tool = useRoomStore((s) => s.tool);
  const select = useRoomStore((s) => s.select);
  const addItem = useRoomStore((s) => s.addItem);
  const dragObject = useRoomStore((s) => s.dragObject);
  const dragOpening = useRoomStore((s) => s.dragOpening);
  const selected = useRoomStore((s) =>
    s.objects.find((o) => o.id === s.selectedId),
  );

  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [custom, setCustom] = useState<{ key: string; view: View } | null>(null);
  const [measure, setMeasure] = useState<{ a: Point; b: Point } | null>(null);
  const [hover, setHover] = useState<Point | null>(null);
  const [calib, setCalib] = useState<Point[]>([]);
  const underlay = useRoomStore((s) =>
    s.underlays.find((u) => u.floor === s.activeFloorId),
  );
  const drawing = tool === "draw";
  const calibrating = tool === "calibrate";
  const movingUnderlay = tool === "underlay";
  // Інший інструмент — точки масштабу вже не потрібні.
  const [calibTool, setCalibTool] = useState(tool);
  if (calibTool !== tool) {
    setCalibTool(tool);
    setCalib([]);
  }
  // Масштаб підбираємо під план лише на вимогу, щоб він не стрибав під час руху стін.
  const [fitTurn, setFitTurn] = useState(0);
  const drag = useRef<
    | { kind: "pan"; px: number; py: number; view: View; moved: boolean }
    | { kind: "measure" }
    | { kind: "underlay"; px: number; py: number; x: number; y: number }
    | {
        kind: "element";
        id: string;
        grab: Point | null; // null — двері чи вікно, їде за вказівником
        px: number;
        py: number;
        moved: boolean;
      }
    | {
        kind: "wall" | "corner" | "room";
        roomId: string;
        index: number;
        base: Layout<Room>; // планування на початку руху
        from: Point;
        px: number;
        py: number;
        moved: boolean;
      }
    | null
  >(null);

  const fitted = useMemo((): View | null => {
    if (!size.w || !size.h) return null;
    const b = boundsOf(
      useRoomStore.getState().rooms.flatMap((r) => r.points),
    );
    return {
      cx: b.cx,
      cy: b.cy,
      scale: Math.min(
        (size.w - RULER) / (b.width + MARGIN * 2),
        (size.h - RULER) / (b.height + MARGIN * 2),
      ),
    };
    // Нова чи видалена кімната — теж привід показати весь план.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, rooms.length, fitTurn]);

  // Власний масштаб діє, доки не зміниться кількість кімнат чи розмір вікна.
  const viewKey = `${size.w}:${size.h}:${rooms.length}:${fitTurn}`;
  const v = custom?.key === viewKey ? custom.view : fitted;
  const setView = useCallback(
    (update: (current: View) => View) =>
      setCustom((c) => {
        const current = c?.key === viewKey ? c.view : fitted;
        return current && { key: viewKey, view: update(current) };
      }),
    [viewKey, fitted],
  );

  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setSize({ w: e.contentRect.width, h: e.contentRect.height }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ox = (size.w + RULER) / 2;
  const oy = (size.h + RULER) / 2;

  const zoom = useCallback(
    (factor: number, px = ox, py = oy) =>
      setView((cur) => {
        const scale = Math.min(Math.max(cur.scale * factor, 0.05), 8);
        const x = cur.cx + (px - ox) / cur.scale;
        const y = cur.cy + (py - oy) / cur.scale;
        return { scale, cx: x - (px - ox) / scale, cy: y - (py - oy) / scale };
      }),
    [ox, oy, setView],
  );

  // React вішає wheel як passive, тому слухаємо напряму.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0012), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoom]);

  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = svg.current!.getBoundingClientRect();
    return {
      x: v!.cx + (e.clientX - r.left - ox) / v!.scale,
      y: v!.cy + (e.clientY - r.top - oy) / v!.scale,
    };
  };

  const onGrab: Grab = (id, e) => {
    if (e.button !== 0 || !v) return;
    e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    select(id);
    const o = useRoomStore.getState().objects.find((x) => x.id === id);
    const p = local(e);
    beginAction();
    drag.current = {
      kind: "element",
      id,
      grab: o ? { x: o.x - p.x, y: o.y - p.y } : null,
      px: e.clientX,
      py: e.clientY,
      moved: false,
    };
  };

  const grabRoom = (
    kind: "wall" | "corner" | "room",
    roomId: string,
    index: number,
    e: ReactPointerEvent,
  ) => {
    if (e.button !== 0 || !v) return;
    e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    if (kind === "room") {
      select(null);
      setActiveRoom(roomId);
    } else selectPart({ kind, roomId, index });
    const { rooms, objects, openings } = useRoomStore.getState();
    beginAction();
    drag.current = {
      kind,
      roomId,
      index,
      base: { rooms, objects, openings },
      from: local(e),
      px: e.clientX,
      py: e.clientY,
      moved: false,
    };
  };

  /** Новий стан кімнат, якщо вказівник прийшов у точку p. */
  const reshaped = (
    d: Extract<typeof drag.current, { base: Layout<Room> }>,
    p: Point,
    free: boolean,
  ) => {
    const { base, roomId, index } = d;
    const dx = p.x - d.from.x;
    const dy = p.y - d.from.y;
    const room = base.rooms.find((r) => r.id === roomId)!;
    if (d.kind === "room") {
      const to = { x: dx, y: dy };
      const by = free ? to : snapRoom(base, roomId, to);
      return moveRoom(base, roomId, by.x, by.y);
    }
    if (d.kind === "corner") {
      const to = { x: room.points[index].x + dx, y: room.points[index].y + dy };
      return moveCorner(
        base,
        roomId,
        index,
        free ? to : snapCorner(base, roomId, index, to),
      );
    }
    const e = edgesOf(room.points)[index];
    const out = -(dx * e.nx + dy * e.ny);
    return moveWall(
      base,
      roomId,
      index,
      free ? out : snapWall(base, roomId, index, out),
    );
  };

  /** Куди стане кут, якщо клацнути в цьому місці. */
  const drawAt = (e: { clientX: number; clientY: number; shiftKey: boolean }) => {
    const s = useRoomStore.getState();
    return snapDrawPoint(local(e), s.draft, s.rooms, v!.scale, e.shiftKey || !s.snap);
  };

  const onDouble = (e: React.MouseEvent) => {
    if (!v || passive) return;
    const p = local(e);
    // Стіна — смуга назовні від контуру; подвійний клік по ній додає кут.
    for (const room of [active, ...rooms.filter((r) => r !== active)]) {
      const hit = nearestOnWalls(room.points, p);
      if (hit.distance > WALL + 2 || contains(room.points, p)) continue;
      const edge = edgesOf(room.points)[hit.edge];
      const at = toGrid(
        Math.hypot(hit.point.x - edge.a.x, hit.point.y - edge.a.y),
      );
      const index = hit.edge;
      if (useRoomStore.getState().editRooms((l) => splitWall(l, room.id, index, at)))
        selectPart({ kind: "corner", roomId: room.id, index: index + 1 });
      return;
    }
  };

  const onDrop = (e: React.DragEvent) => {
    const item = droppedItem(e);
    if (!item || !v) return;
    e.preventDefault();
    addItem(item, local(e));
  };

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!v || e.button > 1) return;
    if (drawing && e.button === 0) {
      const { draft, drawPoint, finishDraw } = useRoomStore.getState();
      const p = drawAt(e);
      const last = draft[draft.length - 1];
      // Клік по першому куту або вдруге в ту саму точку закінчує малювання:
      // дві точки — одна стіна, більше — кімната.
      if (closesDraft(p, draft) || (last && draft.length >= 2 && Math.hypot(p.x - last.x, p.y - last.y) < 0.5)) {
        if (finishDraw()) setHover(null);
      } else if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.5) drawPoint(p);
      return;
    }
    if (calibrating && e.button === 0) {
      const p = local(e);
      setCalib((c) => (c.length >= 2 ? [p] : [...c, p]));
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (movingUnderlay && underlay && e.button === 0) {
      beginAction();
      drag.current = { kind: "underlay", px: e.clientX, py: e.clientY, x: underlay.x, y: underlay.y };
      return;
    }
    if (tool === "measure" && e.button === 0) {
      const p = local(e);
      setMeasure({ a: p, b: p });
      drag.current = { kind: "measure" };
    } else {
      drag.current = { kind: "pan", px: e.clientX, py: e.clientY, view: v, moved: false };
    }
  };

  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (drawing && v && d?.kind !== "pan") setHover(drawAt(e));
    if (calibrating && v) setHover(local(e));
    if (!d || !v) return;
    if (d.kind === "underlay") {
      useRoomStore.getState().patchUnderlay({
        x: d.x + (e.clientX - d.px) / v.scale,
        y: d.y + (e.clientY - d.py) / v.scale,
      });
      return;
    }
    if (d.kind === "measure") {
      const b = local(e);
      setMeasure((m) => {
        if (!m) return m;
        // Shift вирівнює вимір по горизонталі або вертикалі.
        if (e.shiftKey) {
          if (Math.abs(b.x - m.a.x) > Math.abs(b.y - m.a.y)) b.y = m.a.y;
          else b.x = m.a.x;
        }
        return { a: m.a, b };
      });
      return;
    }
    if (d.kind === "element") {
      if (Math.hypot(e.clientX - d.px, e.clientY - d.py) > 3) d.moved = true;
      if (!d.moved) return;
      const p = local(e);
      if (d.grab)
        dragObject(
          d.id,
          { x: p.x + d.grab.x, y: p.y + d.grab.y },
          e.shiftKey,
        );
      else dragOpening(d.id, nearestWall(p, rooms), e.shiftKey);
      return;
    }
    if (d.kind !== "pan") {
      if (Math.hypot(e.clientX - d.px, e.clientY - d.py) > 3) d.moved = true;
      if (!d.moved) return;
      const { layout } = reshaped(d, local(e), e.shiftKey || !useRoomStore.getState().snap);
      if (!layout) return; // так не можна: лишаємо останнє вдале положення
      useRoomStore.setState(layout);
      const count = (l: Layout) =>
        l.rooms.find((r) => r.id === d.roomId)!.points.length;
      // Стіна додала сходинку, тому номери змінилися.
      if (count(layout) !== count(d.base)) selectPart(null);
      return;
    }
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (Math.hypot(dx, dy) > 3) d.moved = true;
    if (d.moved)
      setView(() => ({
        ...d.view,
        cx: d.view.cx - dx / d.view.scale,
        cy: d.view.cy - dy / d.view.scale,
      }));
  };

  const onUp = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (d?.kind === "pan" && !d.moved) {
      select(null);
      const room = v && roomAt(rooms, local(e));
      if (room) setActiveRoom(room.id);
    }
    if (d && d.kind !== "pan" && d.kind !== "measure") endAction();
    drag.current = null;
  };

  const measuring = tool === "measure";
  // Поки міряють, малюють чи ставлять підкладку, стіни й меблі не хапаються.
  const passive = measuring || drawing || calibrating || movingUnderlay;

  return (
    <div className="absolute inset-0 bg-surface">
      <svg
        ref={svg}
        role="img"
        aria-label={`План, кімнат: ${rooms.length}`}
        className="block size-full touch-none select-none"
        style={{ cursor: movingUnderlay ? "move" : passive ? "crosshair" : "grab" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={onDouble}
        onContextMenu={(e) => {
          if (!drawing) return;
          // Права кнопка закінчує малювання, а без точок — виходить із нього.
          e.preventDefault();
          const s = useRoomStore.getState();
          if (s.draft.length >= 2) {
            if (s.finishDraw()) setHover(null);
          } else s.setTool("select");
        }}
        onDragOver={allowItemDrop}
        onDrop={onDrop}
      >
        {v && (
          <>
            <defs>
              <pattern id="grid-s" width={10} height={10} patternUnits="userSpaceOnUse">
                <path d="M10 0H0V10" fill="none" stroke="#eeeff5" strokeWidth={1 / v.scale} />
              </pattern>
              <pattern id="grid-l" width={100} height={100} patternUnits="userSpaceOnUse">
                <path d="M100 0H0V100" fill="none" stroke="#d9dbe8" strokeWidth={1 / v.scale} />
              </pattern>
            </defs>
            <g transform={`translate(${ox} ${oy}) scale(${v.scale}) translate(${-v.cx} ${-v.cy})`}>
              {["grid-s", "grid-l"].map(
                (id) =>
                  (id === "grid-l" || v.scale > 0.6) && (
                    <rect
                      key={id}
                      x={v.cx - ox / v.scale}
                      y={v.cy - oy / v.scale}
                      width={size.w / v.scale}
                      height={size.h / v.scale}
                      fill={`url(#${id})`}
                    />
                  ),
              )}
              {underlay && (
                <image
                  href={underlay.src}
                  x={underlay.x}
                  y={underlay.y}
                  width={underlay.width}
                  height={underlay.height}
                  opacity={underlay.opacity}
                  preserveAspectRatio="none"
                  pointerEvents="none"
                />
              )}
              {movingUnderlay && underlay && (
                <rect
                  x={underlay.x}
                  y={underlay.y}
                  width={underlay.width}
                  height={underlay.height}
                  fill="none"
                  stroke={ACCENT}
                  strokeWidth={2 / v.scale}
                  strokeDasharray={`${8 / v.scale} ${5 / v.scale}`}
                  pointerEvents="none"
                />
              )}
              <FloorBelow scale={v.scale} />
              <RoomAndObjects
                onGrab={passive ? undefined : onGrab}
                onGrabWall={
                  passive
                    ? undefined
                    : (id, i, e) => grabRoom("wall", id, i, e)
                }
              />
              {rooms.map((r) => (
                <RoomLabel
                  key={r.id}
                  room={r}
                  active={r === active}
                  scale={v.scale}
                  onGrab={
                    passive ? undefined : (x, e) => grabRoom("room", x.id, 0, e)
                  }
                />
              ))}
              <WallSizes scale={v.scale} />
              {!passive &&
                active.points.map((p, i) => {
                  const chosen =
                    part?.kind === "corner" &&
                    part.roomId === active.id &&
                    part.index === i;
                  return (
                    <circle
                      key={i}
                      cx={p.x}
                      cy={p.y}
                      r={6 / v.scale}
                      fill={chosen ? ACCENT : "#fff"}
                      stroke={ACCENT}
                      strokeWidth={2 / v.scale}
                      style={{ cursor: "move" }}
                      onPointerDown={(e) => grabRoom("corner", active.id, i, e)}
                    />
                  );
                })}

              {selected && (
                <g
                  transform={`translate(${selected.x} ${selected.y})`}
                  pointerEvents="none"
                  fill={ACCENT}
                  fontSize={12 / v.scale}
                  fontWeight={600}
                  textAnchor="middle"
                  stroke="#fff"
                  strokeWidth={3 / v.scale}
                  paintOrder="stroke"
                >
                  <text y={-2 / v.scale}>{selected.name}</text>
                  <text y={13 / v.scale}>
                    {selected.width} × {selected.depth} см
                  </text>
                </g>
              )}
              {drawing && <DraftLayer hover={hover} scale={v.scale} />}
              {calibrating && calib.length > 0 && (
                <g pointerEvents="none">
                  <line
                    x1={calib[0].x}
                    y1={calib[0].y}
                    x2={(calib[1] ?? hover ?? calib[0]).x}
                    y2={(calib[1] ?? hover ?? calib[0]).y}
                    stroke="#e0457b"
                    strokeWidth={2 / v.scale}
                  />
                  {calib.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r={5 / v.scale} fill="#e0457b" stroke="#fff" strokeWidth={1.5 / v.scale} />
                  ))}
                </g>
              )}
              {measuring && measure && (
                <Dimension
                  x1={measure.a.x}
                  y1={measure.a.y}
                  x2={measure.b.x}
                  y2={measure.b.y}
                  text={`${num2(Math.hypot(measure.b.x - measure.a.x, measure.b.y - measure.a.y) / 100)} м`}
                  scale={v.scale}
                  color={ACCENT}
                />
              )}
            </g>
            <Ruler
              axis="x"
              size={size.w}
              scale={v.scale}
              toPx={(cm) => ox + (cm - v.cx) * v.scale}
              toCm={(px) => v.cx + (px - ox) / v.scale}
            />
            <Ruler
              axis="y"
              size={size.h}
              scale={v.scale}
              toPx={(cm) => oy + (cm - v.cy) * v.scale}
              toCm={(px) => v.cy + (px - oy) / v.scale}
            />
            <rect width={RULER} height={RULER} fill="#fff" />
            <text x={RULER / 2} y={RULER / 2 + 4} fontSize={10} fill={MUTED} textAnchor="middle">
              м
            </text>
          </>
        )}
      </svg>

      {drawing && <DrawPanel onDone={() => setHover(null)} />}
      <p className={`${drawing ? "hidden" : ""} absolute top-9 right-3 px-2.5 py-1 rounded-lg bg-surface/95 border border-line text-[12px] text-ink-2 pointer-events-none`}>
        {calibrating
          ? "Клацніть два кінці відомого розміру на підкладці, наприклад краї стіни з підписаною довжиною. Esc — вийти."
          : movingUnderlay
          ? "Тягніть мишею, щоб сумістити підкладку з планом. Esc — готово."
          : measuring
          ? "Проведіть мишею від точки до точки. Shift — рівна лінія."
          : `Площа підлоги ${num2(rooms.reduce((sum, r) => sum + roomArea(r), 0))} м²`}
      </p>
      {calibrating && underlay && calib.length === 2 && (
        <CalibrateDialog
          drawn={Math.hypot(calib[1].x - calib[0].x, calib[1].y - calib[0].y)}
          onClose={() => setCalib([])}
          onApply={(cm) => {
            const s = useRoomStore.getState();
            beginAction();
            s.setUnderlay(calibrate(underlay, calib[0], calib[1], cm));
            endAction();
            s.setTool("select");
          }}
        />
      )}
      <div className="absolute bottom-20 right-4 p-1.5 flex flex-col gap-1 rounded-panel bg-surface border border-line shadow-lg">
        <IconButton label="Збільшити" onClick={() => zoom(1.25)}>
          <Plus size={18} />
        </IconButton>
        <IconButton label="Зменшити" onClick={() => zoom(0.8)}>
          <Minus size={18} />
        </IconButton>
        <IconButton label="Показати весь план" onClick={() => setFitTurn((n) => n + 1)}>
          <Maximize size={17} />
        </IconButton>
      </div>
    </div>
  );
}
