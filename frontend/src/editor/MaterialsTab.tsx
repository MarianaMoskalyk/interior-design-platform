import { useState } from "react";
import { Check, Grid3x3 } from "lucide-react";
import { MAX_COATS, MAX_RAPPORT, TILE_BAND, isPrep } from "../calc/estimate";
import type { Renovation, Surface } from "../calc/estimate";
import { activeRoom, useRoomStore } from "../store/roomStore";
import type { Room } from "../store/roomStore";
import { NumberField } from "../ui/NumberField";
import { edgeOf } from "./polygon";
import { layered, useEstimate } from "./useEstimate";
import { swatchUrl } from "../store/textures";
import { Button, Segmented } from "../ui";
import TileLayoutDialog from "./TileLayoutDialog";
import { catalog } from "../store/catalog";
import { MEASURE_LABELS, SURFACE_LABELS, UNIT_LABELS } from "./catalogData";
import { num, uah } from "./format";
import { RoomSelect } from "./RoomPanel";

const options = <T extends Surface>(list: T[]) =>
  list.map((value) => ({ value, label: SURFACE_LABELS[value] }));
const FINISH_OPTIONS = options(["floor", "wall", "tile", "ceiling", "baseboard"]);
const PREP_OPTIONS = options(["primer", "putty"]);
const RENOVATION: { value: Renovation; label: string }[] = [
  { value: "refresh", label: "Оновлення" },
  { value: "new", label: "Новий ремонт" },
];

type Part = "all" | "walls" | "area";

/** Шари й ділянка: скільки й де наносити матеріал. */
function WorkFields({ room, surface }: { room: Room; surface: Surface }) {
  const set = useRoomStore((s) => s.setSurfaceWork);
  const scene = useEstimate();
  const current = room.surfaces[surface];
  const estimate = scene.rooms.find((r) => r.room.id === room.id)?.estimate;
  const area = estimate?.surfaces[surface].area ?? 0;
  const wallLike = surface === "wall" || surface === "tile";
  const band = current.band ?? TILE_BAND;
  const high = Math.round(room.height * 100);
  const part: Part =
    current.area !== null ? "area" : current.walls !== null ? "walls" : "all";
  const parts: { value: Part; label: string }[] = [
    { value: "all", label: wallLike ? "Усі стіни" : "Уся" },
    ...(wallLike ? [{ value: "walls" as const, label: "Вибрані" }] : []),
    { value: "area", label: "Ділянка" },
  ];
  const choosePart = (next: Part) =>
    set(surface, {
      walls: next === "walls" ? (current.walls ?? [0]) : null,
      area: next === "area" ? (current.area ?? Math.max(1, Math.round(area))) : null,
    });
  const toggleWall = (edge: number) => {
    const walls = current.walls ?? [];
    const next = walls.includes(edge)
      ? walls.filter((w) => w !== edge)
      : [...walls, edge].sort((a, b) => a - b);
    if (next.length) set(surface, { walls: next });
  };
  const showCoats = layered(surface, current.materialId);
  // Шпалери в рулонах рахуємо смугами, з урахуванням рапорту.
  const roll =
    surface === "wall" &&
    catalog.materials.find((m) => m.id === current.materialId)?.unit === "roll";
  const strips = estimate?.surfaces.wall.strips;
  const [layout, setLayout] = useState(false);
  const pattern = catalog.materials.find((m) => m.id === current.materialId)?.pattern;
  const tiled = (surface === "floor" || surface === "tile") && pattern === "tile" && current.area === null;

  return (
    <div className="mb-3 p-2.5 space-y-2.5 rounded-xl border border-line">
      <p className="text-[12px] font-medium text-ink-2">Обсяг робіт</p>
      {showCoats && (
        <NumberField
          key={`${room.id}:${surface}:coats`}
          label="Шарів"
          unit="шт."
          value={current.coats}
          min={1}
          max={MAX_COATS}
          onCommit={(coats) => set(surface, { coats: Math.round(coats) })}
        />
      )}
      {isPrep(surface) ? (
        <p className="text-[12px] text-ink-2 tabular-nums">
          Наносять на ті самі стіни й стелю, що й оздоблення: {num(area)} м²
          на шар.
        </p>
      ) : (
        <>
          <Segmented
            label="Що обробляємо"
            value={part}
            onChange={choosePart}
            options={parts}
          />
          {part === "walls" && (
            <ul className="grid grid-cols-2 gap-1.5">
              {room.points.map((_, edge) => (
                <li key={edge}>
                  <label className="h-8 px-1.5 flex items-center gap-1.5 rounded-lg border border-line text-[12px] whitespace-nowrap cursor-pointer has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
                    <input
                      type="checkbox"
                      checked={current.walls?.includes(edge) ?? false}
                      onChange={() => toggleWall(edge)}
                      className="accent-accent"
                    />
                    Стіна {edge + 1}
                    <span className="ml-auto text-[11px] text-ink-2 tabular-nums">
                      {num(edgeOf(room.points, edge).length / 100)} м
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {surface === "tile" && part !== "area" && (
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                key={`${room.id}:tile:from`}
                label="Від підлоги"
                unit="см"
                value={band.from}
                min={0}
                max={high - 10}
                onCommit={(from) => set("tile", { band: { from, to: Math.max(band.to, from + 10) } })}
              />
              <NumberField
                key={`${room.id}:tile:to`}
                label="До висоти"
                unit="см"
                value={Math.min(band.to, high)}
                min={10}
                max={high}
                onCommit={(to) => set("tile", { band: { from: Math.min(band.from, to - 10), to } })}
              />
            </div>
          )}
          {roll && part !== "area" && (
            <>
              <NumberField
                key={`${room.id}:wall:rapport`}
                label="Рапорт малюнка"
                unit="см"
                value={current.rapport ?? 0}
                min={0}
                max={MAX_RAPPORT}
                onCommit={(rapport) => set("wall", { rapport })}
              />
              {strips && strips.count > 0 && (
                <p className="text-[12px] text-ink-2 tabular-nums">
                  {strips.count} смуг по {num(strips.length / 100)} м, у рулоні{" "}
                  {strips.perRoll}. Рапорт указано на етикетці; 0 — малюнок
                  без підгонки.
                </p>
              )}
            </>
          )}
          {surface === "tile" && (
            <p className="text-[12px] text-ink-2">
              Фартух на кухні — зазвичай від 85 до 145 см, у ванній — до 200 см
              або до стелі. Фарби на ці стіни піде менше.
            </p>
          )}
          {part === "area" && (
            <NumberField
              key={`${room.id}:${surface}:area`}
              label="Площа ділянки"
              unit="м²"
              value={current.area}
              min={0.1}
              max={10000}
              onCommit={(value) => set(surface, { area: value })}
            />
          )}
          <p className="text-[12px] text-ink-2 tabular-nums">
            У розрахунку: {num(area)} м²
            {showCoats && current.coats > 1 && ` × ${current.coats} шари`}
          </p>
          {tiled && (
            <Button className="w-full" onClick={() => setLayout(true)}>
              <Grid3x3 size={16} /> Розкладка плитки
            </Button>
          )}
          {layout && tiled && (
            <TileLayoutDialog
              room={room}
              surface={surface as "floor" | "tile"}
              onClose={() => setLayout(false)}
            />
          )}
        </>
      )}
    </div>
  );
}

export default function MaterialsTab() {
  const surface = useRoomStore((s) => s.activeSurface);
  const setSurface = useRoomStore((s) => s.setActiveSurface);
  const current = useRoomStore((s) => {
    const r = activeRoom(s);
    return r.surfaces[r.renovation !== "new" && isPrep(s.activeSurface) ? "wall" : s.activeSurface];
  });
  const assign = useRoomStore((s) => s.assignMaterial);
  const setColor = useRoomStore((s) => s.setMaterialColor);
  const room = useRoomStore(activeRoom);
  const setRenovation = useRoomStore((s) => s.setRenovation);
  const fresh = room.renovation === "new";
  // Із «нового ремонту» повернулися до оновлення — підготовки вже немає.
  const shown = !fresh && isPrep(surface) ? "wall" : surface;

  return (
    <>
      <RoomSelect />
      <Segmented
        label="Ремонт"
        value={room.renovation}
        onChange={setRenovation}
        options={RENOVATION}
        className="mb-1"
      />
      <p className="mb-2.5 text-[12px] text-ink-2">
        {fresh
          ? "Перед оздобленням стіни й стелю ґрунтують і шпаклюють."
          : "Матеріал наносять на готову основу, без підготовки."}
      </p>
      <Segmented
        label="Поверхня"
        value={shown}
        onChange={setSurface}
        options={FINISH_OPTIONS}
        wrap
      />
      {fresh && (
        <Segmented
          label="Підготовка"
          value={shown}
          onChange={setSurface}
          options={PREP_OPTIONS}
          className="mt-1.5"
        />
      )}
      <p className="my-2.5 text-[12px] text-ink-2">
        Виберіть поверхню тут або натисніть на неї у 3D.
      </p>
      {shown !== "baseboard" && <WorkFields room={room} surface={shown} />}
      <ul className="space-y-2">
        {catalog.materials.filter((m) => m.surface_type === shown).map((m) => {
          const active = m.id === current.materialId;
          const color = active ? current.color : m.colors[0];
          return (
            <li
              key={m.id}
              className={`rounded-xl border ${
                active ? "border-accent bg-accent-soft" : "border-line"
              }`}
            >
              <button
                type="button"
                aria-pressed={active}
                onClick={() => assign(shown, active ? null : m.id)}
                title={active ? "Прибрати матеріал" : `Призначити: ${m.name}`}
                className="w-full p-2 flex items-center gap-3 text-left"
              >
                <img
                  src={swatchUrl(m.pattern, color)}
                  alt=""
                  className="size-11 shrink-0 rounded-lg border border-line object-cover"
                />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-medium">{m.name}</span>
                  <span className="block text-[12px] text-ink-2 tabular-nums">
                    {m.price_per_unit === null
                      ? "Ціну не задано"
                      : `${uah(m.price_per_unit)} / ${UNIT_LABELS[m.unit]}`}
                    {m.unit === "piece"
                      ? `, планка ${num(m.coverage_per_unit)} м`
                      : m.unit !== "m2" &&
                        `, вистачає на ${num(m.coverage_per_unit)} ${MEASURE_LABELS[m.surface_type]}`}
                  </span>
                </span>
                {active && <Check size={18} className="shrink-0 text-accent" />}
              </button>
              {active && (
                <div className="px-2 pb-2.5">
                  <p className="mb-1.5 text-[12px] text-ink-2">Текстура</p>
                  <div className="flex gap-2">
                    {m.colors.map((c, i) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Варіант ${i + 1}`}
                        aria-pressed={c === color}
                        onClick={() => setColor(shown, c)}
                        className={`size-9 overflow-hidden rounded-lg border-2 ${
                          c === color ? "border-accent" : "border-line"
                        }`}
                      >
                        <img
                          src={swatchUrl(m.pattern, c)}
                          alt=""
                          className="size-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
