import { Check } from "lucide-react";
import { OVERHANG, PITCH, roofArea } from "../calc/roof";
import type { RoofKind } from "../calc/roof";
import { catalog } from "../store/catalog";
import { useRoomStore } from "../store/roomStore";
import { swatchUrl } from "../store/textures";
import { useBuilding } from "../store/useBuilding";
import { Segmented } from "../ui";
import { NumberField } from "../ui/NumberField";
import { UNIT_LABELS } from "./catalogData";
import { num, num2, uah } from "./format";
import { topRooms } from "./useEstimate";

const KINDS: { value: RoofKind | "none"; label: string }[] = [
  { value: "none", label: "Без даху" },
  { value: "flat", label: "Плаский" },
  { value: "gable", label: "Двосхилий" },
];

/** Дах будинку: вид, кут, звис і покрівля. */
export default function RoofSection() {
  const roof = useRoomStore((s) => s.roof);
  const setRoof = useRoomStore((s) => s.setRoof);
  const setMaterial = useRoomStore((s) => s.setRoofMaterial);
  const setColor = useRoomStore((s) => s.setRoofColor);
  const { rooms, floors } = useBuilding();
  const top = topRooms(rooms, floors);
  return (
    <>
      <Segmented
        label="Вид даху"
        value={roof?.kind ?? "none"}
        onChange={(v) => setRoof(v === "none" ? null : { kind: v })}
        options={KINDS}
      />
      {roof && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {roof.kind === "gable" && (
              <NumberField
                label="Кут схилу"
                unit="°"
                value={roof.pitch}
                min={PITCH.min}
                max={PITCH.max}
                onCommit={(pitch) => setRoof({ pitch })}
              />
            )}
            <NumberField
              label="Звис за стіни"
              unit="см"
              value={roof.overhang}
              min={OVERHANG.min}
              max={OVERHANG.max}
              onCommit={(overhang) => setRoof({ overhang })}
            />
          </div>
          <p className="mt-2 text-[12px] text-ink-2">
            Дах накриває верхній поверх. Площа покрівлі:{" "}
            <span className="font-medium text-ink tabular-nums">
              {num2(roofArea(roof, top))} м²
            </span>
            . Показати чи сховати його у 3D — кнопкою з будиночком унизу.
          </p>
          <p className="mt-3 mb-1.5 text-[12px] text-ink-2">Покрівля</p>
          <ul className="space-y-2">
            {catalog.materials
              .filter((m) => m.surface_type === "roof")
              .map((m) => {
                const active = m.id === roof.materialId;
                const color = active ? roof.color : m.colors[0];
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
                      onClick={() => setMaterial(active ? null : m.id)}
                      title={active ? "Прибрати покрівлю" : `Вибрати: ${m.name}`}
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
                          {m.unit !== "m2" &&
                            `, вистачає на ${num(m.coverage_per_unit)} м²`}
                        </span>
                      </span>
                      {active && <Check size={18} className="shrink-0 text-accent" />}
                    </button>
                    {active && m.colors.length > 1 && (
                      <div className="px-2 pb-2.5 flex gap-2">
                        {m.colors.map((c, i) => (
                          <button
                            key={c}
                            type="button"
                            aria-label={`Колір ${i + 1}`}
                            aria-pressed={c === color}
                            onClick={() => setColor(c)}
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
                    )}
                  </li>
                );
              })}
          </ul>
        </>
      )}
    </>
  );
}
