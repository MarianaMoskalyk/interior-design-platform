import { Check } from "lucide-react";
import { activeRoom, useRoomStore } from "../store/roomStore";
import { swatchUrl } from "../store/textures";
import { Segmented } from "../ui";
import { catalog } from "../store/catalog";
import { MEASURE_LABELS, SURFACE_LABELS, UNIT_LABELS } from "./catalogData";
import { num, uah } from "./format";
import { RoomSelect } from "./RoomPanel";

const SURFACES = (["floor", "wall", "ceiling", "baseboard"] as const).map((value) => ({
  value,
  label: SURFACE_LABELS[value],
}));

export default function MaterialsTab() {
  const surface = useRoomStore((s) => s.activeSurface);
  const setSurface = useRoomStore((s) => s.setActiveSurface);
  const current = useRoomStore((s) => activeRoom(s).surfaces[surface]);
  const assign = useRoomStore((s) => s.assignMaterial);
  const setColor = useRoomStore((s) => s.setMaterialColor);

  return (
    <>
      <RoomSelect />
      <Segmented
        label="Поверхня"
        value={surface}
        onChange={setSurface}
        options={SURFACES}
      />
      <p className="my-2.5 text-[12px] text-ink-2">
        Виберіть поверхню тут або натисніть на неї у 3D.
      </p>
      <ul className="space-y-2">
        {catalog.materials.filter((m) => m.surface_type === surface).map((m) => {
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
                onClick={() => assign(surface, active ? null : m.id)}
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
                        onClick={() => setColor(surface, c)}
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
