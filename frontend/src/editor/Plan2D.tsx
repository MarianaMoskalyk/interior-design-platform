import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { beginAction, endAction } from "../store/history";
import { modelOf } from "../store/catalog";
import { useRoomStore } from "../store/roomStore";
import { IconButton } from "../ui";
import { num2 } from "./format";
import { allowItemDrop, droppedItem } from "./dnd";
import { SEVERITY_COLOR, useSeverity } from "./useIssues";
import { isDoubleDoor, nearestWall, wallAnchor } from "./geometry";
import type { Opening, SceneObject } from "./geometry";

const WALL = 12; // товщина стіни на плані, см
const RULER = 24; // товщина лінійки, px
const MARGIN = 90; // місце навколо кімнати для розмірів, см
const INK = "#1d2030";
const MUTED = "#565b70";
const ACCENT = "#6557e0";

interface View {
  cx: number; // центр видимої області, см
  cy: number;
  scale: number; // px на см
}

/** Умовне позначення об'єкта; локальні координати від центра, см. */
const Symbol2D = memo(function Symbol2D({ o }: { o: SceneObject }) {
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
    case "chair":
    case "bar-stool":
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={5} {...base} />
          <line x1={-w / 2} x2={w / 2} y1={-d / 2 + d * 0.15} y2={-d / 2 + d * 0.15} {...base} />
        </>
      );
    case "rug":
      return (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} strokeDasharray="4 3" {...base} />
      );
    default:
      return <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} {...base} />;
  }
});

/** Двері або вікно; локальна +Y дивиться в кімнату, стіна — у бік −Y. */
function OpeningSymbol({ o }: { o: Opening }) {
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
      ) : isDoubleDoor(w) ? (
        [leaf(-w / 2, w / 2), leaf(w / 2, w / 2)]
      ) : (
        leaf(o.flip ? w / 2 : -w / 2, w)
      )}
    </>
  );
}

type Grab = (id: string, e: ReactPointerEvent) => void;

function RoomAndObjects({ onGrab }: { onGrab?: Grab }) {
  const room = useRoomStore((s) => s.dimensions);
  const objects = useRoomStore((s) => s.objects);
  const selectedId = useRoomStore((s) => s.selectedId);
  const openings = useRoomStore((s) => s.openings);
  const severity = useSeverity();
  const L = room.length * 100;
  const W = room.width * 100;
  // Килими лежать під рештою об'єктів.
  const ordered = [...objects].sort(
    (a, b) => Number(modelOf(b.itemId) === "rug") - Number(modelOf(a.itemId) === "rug"),
  );
  return (
    <>
      <path
        fillRule="evenodd"
        fill={INK}
        d={`M${-WALL} ${-WALL}H${L + WALL}V${W + WALL}H${-WALL}ZM0 0V${W}H${L}V0Z`}
      />
      {openings.map((o) => {
        const a = wallAnchor(o.wall, o.offset, room);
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
  const { length, width } = useRoomStore((s) => s.dimensions);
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
        viewBox={`${-pad} ${-pad} ${length * 100 + pad * 2} ${width * 100 + pad * 2}`}
      >
        <RoomAndObjects />
      </svg>
    </button>
  );
}

/** Розмірна лінія з підписом. */
function Dimension({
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

interface Point {
  x: number;
  y: number;
}

export default function Plan2D() {
  const room = useRoomStore((s) => s.dimensions);
  const tool = useRoomStore((s) => s.tool);
  const select = useRoomStore((s) => s.select);
  const addItem = useRoomStore((s) => s.addItem);
  const dragObject = useRoomStore((s) => s.dragObject);
  const dragOpening = useRoomStore((s) => s.dragOpening);
  const selected = useRoomStore((s) =>
    s.objects.find((o) => o.id === s.selectedId),
  );
  const L = room.length * 100;
  const W = room.width * 100;

  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [custom, setCustom] = useState<{ key: string; view: View } | null>(null);
  const [measure, setMeasure] = useState<{ a: Point; b: Point } | null>(null);
  const drag = useRef<
    | { kind: "pan"; px: number; py: number; view: View; moved: boolean }
    | { kind: "measure" }
    | {
        kind: "element";
        id: string;
        grab: Point | null; // null — двері чи вікно, їде за вказівником
        px: number;
        py: number;
        moved: boolean;
      }
    | null
  >(null);

  const fitted = useMemo((): View | null => {
    if (!size.w || !size.h) return null;
    return {
      cx: L / 2,
      cy: W / 2,
      scale: Math.min(
        (size.w - RULER) / (L + MARGIN * 2),
        (size.h - RULER) / (W + MARGIN * 2),
      ),
    };
  }, [size, L, W]);

  // Власний масштаб діє, доки не зміниться розмір кімнати чи вікна.
  const viewKey = `${size.w}:${size.h}:${L}:${W}`;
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

  const onDrop = (e: React.DragEvent) => {
    const item = droppedItem(e);
    if (!item || !v) return;
    e.preventDefault();
    addItem(item, local(e));
  };

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!v || e.button > 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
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
    if (!d || !v) return;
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
      else dragOpening(d.id, nearestWall(p.x, p.y, room), e.shiftKey);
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

  const onUp = () => {
    const d = drag.current;
    if (d?.kind === "pan" && !d.moved) select(null);
    if (d?.kind === "element") endAction();
    drag.current = null;
  };

  const measuring = tool === "measure";
  const off = v ? Math.max(45, 26 / v.scale) : 45;

  return (
    <div className="absolute inset-0 bg-surface">
      <svg
        ref={svg}
        role="img"
        aria-label={`План кімнати ${num2(room.length)} на ${num2(room.width)} м`}
        className="block size-full touch-none select-none"
        style={{ cursor: measuring ? "crosshair" : "grab" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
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
              <RoomAndObjects onGrab={measuring ? undefined : onGrab} />

              <Dimension x1={0} y1={-off} x2={L} y2={-off} text={`${num2(room.length)} м`} scale={v.scale} />
              <Dimension x1={0} y1={W + off} x2={L} y2={W + off} text={`${num2(room.length)} м`} scale={v.scale} />
              <Dimension x1={-off} y1={0} x2={-off} y2={W} text={`${num2(room.width)} м`} scale={v.scale} />
              <Dimension x1={L + off} y1={0} x2={L + off} y2={W} text={`${num2(room.width)} м`} scale={v.scale} />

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

      <p className="absolute top-9 right-3 px-2.5 py-1 rounded-lg bg-surface/95 border border-line text-[12px] text-ink-2 pointer-events-none">
        {measuring
          ? "Проведіть мишею від точки до точки. Shift — рівна лінія."
          : `Площа підлоги ${num2(room.length * room.width)} м²`}
      </p>
      <div className="absolute bottom-20 right-4 p-1.5 flex flex-col gap-1 rounded-panel bg-surface border border-line shadow-lg">
        <IconButton label="Збільшити" onClick={() => zoom(1.25)}>
          <Plus size={18} />
        </IconButton>
        <IconButton label="Зменшити" onClick={() => zoom(0.8)}>
          <Minus size={18} />
        </IconButton>
        <IconButton label="Показати весь план" onClick={() => setCustom(null)}>
          <Maximize size={17} />
        </IconButton>
      </div>
    </div>
  );
}
