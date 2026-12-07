import type { Opening, SceneObject } from "../editor/geometry";
import { roomArea, wallAnchor } from "../editor/geometry";
import { boundsOf, contains, edgesOf, innerPoint, outline } from "../editor/polygon";
import type { Point } from "../editor/polygon";
import { num2 } from "../editor/format";
import { Dimension, OpeningSymbol, Symbol2D } from "../editor/Plan2D";
import type { Room } from "../store/roomStore";
import { isElectric } from "../store/catalog";
import { onElectricPlan } from "./sheets";
import type { FurnitureRow, OpeningRow } from "./sheets";

export type SheetKind = "measure" | "furniture" | "electric";

const WALL = 12; // як на 2D-плані, см
const MARGIN = 110; // поле навколо плану для розмірів, см
/** Ширина аркуша на екрані й у PDF, px: від неї залежить розмір підписів. */
const SHEET_PX = 1000;
const INK = "#1d2030";
const MUTED = "#565b70";
const MARK = "#6557e0";

const path = (pts: Point[]) => `M${pts.map((p) => `${p.x} ${p.y}`).join("L")}Z`;

/** Підпис у кружечку: номер меблів чи позначка прорізу. */
function Tag({ at, text, px }: { at: Point; text: string; px: number }) {
  const r = Math.max(9, text.length * 3.6 + 4) * px;
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <circle r={r} fill="#fff" stroke={MARK} strokeWidth={1.2 * px} />
      <text
        fontSize={10 * px}
        fontWeight={700}
        fill={MARK}
        textAnchor="middle"
        dominantBaseline="central"
      >
        {text}
      </text>
    </g>
  );
}

/**
 * Один аркуш креслення поверху. measure — обмірний план з розмірами стін
 * і прорізів, furniture — розстановка меблів, electric — розетки, вимикачі
 * й світильники з висотою від підлоги.
 */
export default function PlanSheet({
  kind,
  rooms,
  openings,
  objects,
  openingMarks,
  furnitureMarks,
}: {
  kind: SheetKind;
  rooms: Room[];
  openings: Opening[];
  objects: SceneObject[];
  openingMarks: OpeningRow[];
  furnitureMarks: FurnitureRow[];
}) {
  const b = boundsOf(rooms.flatMap((r) => r.points));
  const vb = {
    x: b.minX - MARGIN,
    y: b.minY - MARGIN,
    w: b.width + MARGIN * 2,
    h: b.height + MARGIN * 2,
  };
  const scale = SHEET_PX / vb.w; // px на см
  const px = 1 / scale;
  const shown =
    kind === "furniture"
      ? objects.filter((o) => !onElectricPlan(o))
      : kind === "electric"
        ? objects.filter(onElectricPlan)
        : [];

  return (
    <svg
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      className="block w-full h-auto max-h-[70vh] print:max-h-[150mm] bg-white"
      role="img"
    >
      {/* Стіни */}
      {rooms.map((r) => (
        <path
          key={r.id}
          fillRule="evenodd"
          fill={INK}
          d={path(outline(r.points, WALL)) + path(r.points)}
        />
      ))}

      {/* Прорізи й їхні позначки */}
      {openings.map((o) => {
        const a = wallAnchor(o, rooms);
        const mark = openingMarks.find((m) => m.id === o.id);
        return (
          <g key={o.id}>
            <g
              transform={`translate(${a.x} ${a.y}) rotate(${a.rotation})`}
              fill="#fff"
              stroke={INK}
              strokeWidth={1.2}
            >
              <OpeningSymbol o={o} />
            </g>
            {kind === "measure" && mark && (
              <g transform={`translate(${a.x} ${a.y}) rotate(${a.rotation})`}>
                <Tag at={{ x: 0, y: -WALL - 16 * px }} text={mark.mark} px={px} />
                <text
                  y={34 * px}
                  fontSize={10 * px}
                  fill={MUTED}
                  textAnchor="middle"
                  transform={Math.abs(a.rotation) > 90 ? `rotate(180 0 ${30 * px})` : undefined}
                >
                  {o.width}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Внутрішні розміри стін кожної кімнати */}
      {kind === "measure" &&
        rooms.flatMap((r) =>
          edgesOf(r.points).map((e, i) => {
            const d = 26 * px;
            return (
              <Dimension
                key={`${r.id}:${i}`}
                x1={e.a.x + e.nx * d}
                y1={e.a.y + e.ny * d}
                x2={e.b.x + e.nx * d}
                y2={e.b.y + e.ny * d}
                text={`${Math.round(e.length)}`}
                scale={scale}
              />
            );
          }),
        )}

      {/* Меблі чи електрика */}
      {shown.map((o) => (
        <g
          key={o.id}
          transform={`translate(${o.x} ${o.y}) rotate(${o.rotation})`}
          fill="#f7f7fb"
          stroke={kind === "electric" ? MARK : "#6f7488"}
          strokeWidth={1.2}
        >
          {/* Розетки й вимикачі крихітні: на аркуші малюємо їх сталого розміру. */}
          <g transform={kind === "electric" && isElectric(o.itemId) ? `scale(${1.6 * px})` : undefined}>
            <Symbol2D o={o} />
          </g>
        </g>
      ))}
      {kind === "furniture" &&
        shown.map((o) => {
          const mark = furnitureMarks.find((m) => m.id === o.id);
          return mark && <Tag key={o.id} at={o} text={String(mark.mark)} px={px} />;
        })}
      {kind === "electric" &&
        shown.map((o) => {
          const at = labelBeside(o, rooms, 26 * px);
          return (
          <text
            key={o.id}
            x={at.x}
            y={at.y}
            dominantBaseline="central"
            fontSize={11 * px}
            fontWeight={600}
            fill={MARK}
            textAnchor="middle"
            stroke="#fff"
            strokeWidth={3 * px}
            paintOrder="stroke"
          >
            {Math.round((o.elevation ?? 0) + o.height / 2)}
          </text>
          );
        })}

      {/* Назви кімнат */}
      {rooms.map((r) => {
        const c = innerPoint(r.points);
        return (
          <g
            key={r.id}
            transform={`translate(${c.x} ${c.y})`}
            textAnchor="middle"
            fill={INK}
            stroke="#fff"
            strokeWidth={3 * px}
            paintOrder="stroke"
            opacity={kind === "measure" ? 1 : 0.75}
          >
            <text fontSize={13 * px} fontWeight={700}>
              {r.name}
            </text>
            <text y={15 * px} fontSize={11 * px} fill={MUTED}>
              {num2(roomArea(r))} м², h = {num2(r.height)} м
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Місце для підпису поруч із точкою на стіні: усередині кімнати. */
function labelBeside(o: SceneObject, rooms: Room[], d: number): Point {
  const a = (o.rotation * Math.PI) / 180;
  for (const s of [1, -1]) {
    const p = { x: o.x - Math.sin(a) * d * s, y: o.y + Math.cos(a) * d * s };
    if (rooms.some((r) => contains(r.points, p))) return p;
  }
  return { x: o.x, y: o.y + d };
}
