import { useMemo, useState } from "react";
import { TILE_BAND } from "../calc/estimate";
import { layoutTiles, wallStrip } from "../calc/tileLayout";
import type { TileOptions, TilePattern, TileStart } from "../calc/tileLayout";
import { useRoomStore } from "../store/roomStore";
import type { Room } from "../store/roomStore";
import { Modal, Segmented } from "../ui";
import { NumberField } from "../ui/NumberField";
import { num } from "./format";
import { holesIn } from "./geometry";
import { edgeOf } from "./polygon";
import type { Point } from "./polygon";

const PATTERNS: { value: TilePattern; label: string }[] = [
  { value: "straight", label: "Пряма" },
  { value: "offset", label: "Зі зсувом" },
  { value: "diagonal", label: "Діагональ" },
];
const STARTS: { value: TileStart; label: string }[] = [
  { value: "corner", label: "Від кута" },
  { value: "center", label: "Від центру" },
];

/** Типові розміри: підлога — 60×60, стіни — 20×30. */
const DEFAULTS = {
  floor: { width: 60, height: 60, perBox: 4 },
  tile: { width: 20, height: 30, perBox: 25 },
};

const pts = (p: Point[]) => p.map((q) => `${q.x},${q.y}`).join(" ");

/** Калькулятор розкладки: підлога кімнати або стіна під плиткою. */
export default function TileLayoutDialog({
  room,
  surface,
  onClose,
}: {
  room: Room;
  surface: "floor" | "tile";
  onClose: () => void;
}) {
  const openings = useRoomStore((s) => s.openings);
  const rooms = useRoomStore((s) => s.rooms);
  const work = room.surfaces[surface];
  const walls = surface === "tile" ? (work.walls ?? room.points.map((_, i) => i)) : [];
  const [wall, setWall] = useState(walls[0] ?? 0);
  const [opts, setOpts] = useState<TileOptions>({
    ...DEFAULTS[surface],
    joint: 2,
    pattern: "straight",
    start: surface === "floor" ? "center" : "corner",
  });
  const set = (patch: Partial<TileOptions>) => setOpts((o) => ({ ...o, ...patch }));

  // Підлога — сам план; стіна — розгортка смуги з прорізами.
  const { shape, holes, flip } = useMemo(() => {
    if (surface === "floor") return { shape: room.points, holes: [], flip: false };
    const band = work.band ?? TILE_BAND;
    const top = Math.min(band.to, room.height * 100);
    const strip = wallStrip(
      edgeOf(room.points, wall).length,
      { from: Math.min(band.from, top), to: top },
      holesIn(room, wall, openings, rooms).map((h) => ({
        from: h.from,
        to: h.to,
        bottom: h.opening.sill,
        top: h.opening.sill + h.opening.height,
      })),
    );
    return { ...strip, flip: true };
  }, [surface, room, work.band, wall, openings, rooms]);

  const result = useMemo(() => {
    try {
      return layoutTiles(shape, opts, holes);
    } catch (e) {
      return e instanceof Error ? e.message : "Не вдалося розкласти";
    }
  }, [shape, opts, holes]);

  const xs = shape.map((p) => p.x);
  const ys = shape.map((p) => p.y);
  const pad = 10;
  const x0 = Math.min(...xs) - pad;
  const y0 = Math.min(...ys) - pad;
  const w = Math.max(...xs) - Math.min(...xs) + pad * 2;
  const h = Math.max(...ys) - Math.min(...ys) + pad * 2;

  return (
    <Modal
      wide
      title={surface === "floor" ? `Розкладка плитки: ${room.name}` : `Плитка на стіні ${wall + 1}`}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
        <div className="space-y-2.5">
          {surface === "tile" && walls.length > 1 && (
            <label className="block">
              <span className="block mb-1 text-[12px] text-ink-2">Стіна</span>
              <select
                value={wall}
                onChange={(e) => setWall(Number(e.target.value))}
                className="w-full h-9 px-2 rounded-control border border-line bg-surface text-[13px]"
              >
                {walls.map((i) => (
                  <option key={i} value={i}>
                    Стіна {i + 1}, {num(edgeOf(room.points, i).length / 100)} м
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Ширина" unit="см" value={opts.width} min={2} max={300} onCommit={(width) => set({ width })} />
            <NumberField label="Довжина" unit="см" value={opts.height} min={2} max={300} onCommit={(height) => set({ height })} />
            <NumberField label="Шов" unit="мм" value={opts.joint} min={0} max={20} onCommit={(joint) => set({ joint })} />
            <NumberField
              label="В упаковці"
              unit="шт."
              value={opts.perBox}
              min={0}
              max={500}
              onCommit={(perBox) => set({ perBox: Math.round(perBox) })}
            />
          </div>
          <Segmented label="Укладання" value={opts.pattern} onChange={(pattern) => set({ pattern })} options={PATTERNS} />
          <Segmented label="Початок" value={opts.start} onChange={(start) => set({ start })} options={STARTS} />
        </div>

        <div className="min-w-0">
          <svg
            viewBox={`${x0} ${y0} ${w} ${h}`}
            className="w-full max-h-[360px] rounded-control border border-line bg-canvas"
            role="img"
            aria-label="Схема розкладки: світлі плитки цілі, помаранчеві — підрізані"
          >
            <g transform={flip ? `translate(0 ${y0 * 2 + h}) scale(1 -1)` : undefined}>
              <defs>
                <clipPath id="tile-shape">
                  <polygon points={pts(shape)} />
                </clipPath>
              </defs>
              <g clipPath="url(#tile-shape)">
                {typeof result !== "string" &&
                  result.tiles.map((t, i) => (
                    <polygon
                      key={i}
                      points={pts(t.corners)}
                      fill={t.cut ? "#f6c48f" : "#ffffff"}
                      stroke="#8a90a6"
                      strokeWidth={0.6}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                {holes.map((hole, i) => (
                  <polygon key={i} points={pts(hole)} fill="#d9dbe4" />
                ))}
              </g>
              <polygon
                points={pts(shape)}
                fill="none"
                stroke="#1d2030"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          </svg>
          {typeof result === "string" ? (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              {result}
            </p>
          ) : (
            <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[13px] tabular-nums">
              {[
                ["Цілих", `${result.whole} шт.`],
                ["Підрізати", `${result.cut} шт.`],
                ["Купити", `${result.buy} шт.`],
                ["Упаковок", result.boxes === null ? "—" : `${result.boxes}`],
              ].map(([k, v]) => (
                <div key={k} className="p-2 rounded-control bg-canvas">
                  <dt className="text-[12px] text-ink-2">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-2 text-[12px] text-ink-2">
            Площа {typeof result === "string" ? "—" : `${num(result.area)} м²`}. Купити = цілі +
            підрізані + 5&nbsp;% на бій. Від центру — шов посередині, підрізка рівна з
            обох боків.
          </p>
        </div>
      </div>
    </Modal>
  );
}
