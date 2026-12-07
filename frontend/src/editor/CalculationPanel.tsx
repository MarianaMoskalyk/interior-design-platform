import { Calculator, Layers } from "lucide-react";
import { SURFACES } from "../calc/estimate";
import { activeRoom, useRoomStore } from "../store/roomStore";
import { swatchUrl } from "../store/textures";
import { Button, Panel } from "../ui";
import { NumberField } from "../ui/NumberField";
import { MEASURE_LABELS, SURFACE_LABELS, UNIT_LABELS } from "./catalogData";
import { num, num2, uah2 } from "./format";
import { RoomSelect } from "./RoomPanel";
import { findMaterial, priceOf, useEstimate } from "./useEstimate";

export default function CalculationPanel() {
  const scene = useEstimate();
  const room = useRoomStore(activeRoom);
  const { estimate } = scene.rooms.find((r) => r.room.id === room.id)!;
  const { surfaces } = room;
  // Ґрунтовка й шпаклівка — лише для нового ремонту.
  const shown = SURFACES.filter((s) => estimate.surfaces[s].included);
  const many = scene.rooms.length > 1;
  const setPrice = useRoomStore((s) => s.setCustomPrice);
  const openMaterials = useRoomStore((s) => s.openMaterials);

  return (
    <>
      <Panel title="Розрахунок наживо" icon={<Calculator size={18} />}>
        <RoomSelect />
        <table className="w-full text-[12px] tabular-nums">
          <thead>
            <tr className="text-left text-ink-2 align-bottom">
              <th className="pb-2 font-medium">
                Поверхня
                <br />
                м² / м
              </th>
              <th className="pb-2 pl-1 font-medium text-right">Площа</th>
              <th className="pb-2 pl-1 font-medium text-right">
                Запас
                <br />
                +10&nbsp;%
              </th>
              <th className="pb-2 pl-1 font-medium text-right">К-сть</th>
              <th className="pb-2 pl-1 font-medium text-right">
                Вартість,
                <br />
                грн
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((s) => {
              const e = estimate.surfaces[s];
              const m = findMaterial(surfaces[s].materialId);
              return (
                <tr key={s} className="border-t border-line">
                  <th className="py-2 text-left font-medium">
                    {SURFACE_LABELS[s]}
                    {s === "baseboard" && (
                      <span className="font-normal text-ink-2">, м</span>
                    )}
                    {e.coats > 1 && (
                      <span className="block font-normal text-ink-2">
                        {e.coats} шари
                      </span>
                    )}
                  </th>
                  <td className="py-2 pl-1 text-right">{num2(e.area)}</td>
                  <td className="py-2 pl-1 text-right">{num2(e.reserve)}</td>
                  <td className="py-2 pl-1 text-right whitespace-nowrap">
                    {m && e.quantity !== null
                      ? `${num(e.quantity)} ${UNIT_LABELS[m.unit]}`
                      : "—"}
                  </td>
                  <td className="py-2 pl-1 text-right">
                    {e.cost !== null ? (
                      num2(e.cost)
                    ) : m ? (
                      <span title="Ціну не задано">не визна&shy;чено</span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-1 text-[12px] text-ink-2 tabular-nums">
          Від площі стін віднято двері, вікна й отвори:{" "}
          {num2(estimate.openingsArea)} м². Кількість = площа + 10&nbsp;% ×
          шари ÷ покриття одиниці; шпалери в рулонах — смугами.
        </p>
        <div className="mt-2 px-3 min-h-11 py-1.5 flex items-center justify-between gap-2 rounded-control bg-accent-soft text-accent-strong font-semibold">
          <span className="text-[13px]">
            {estimate.hasUnknownCost
              ? "Разом, без невідомих цін"
              : many
                ? "Ця кімната"
                : "Разом"}
          </span>
          <span className="text-[16px] tabular-nums whitespace-nowrap">
            {uah2(estimate.total)}
          </span>
        </div>
        {scene.roof && (
          <p className="mt-2 px-3 flex items-baseline justify-between gap-2 text-[13px]">
            <span>
              Покрівля даху{" "}
              <span className="text-ink-2 tabular-nums">{num2(scene.roof.area)} м²</span>
            </span>
            <span className="tabular-nums whitespace-nowrap">
              {scene.roof.cost !== null
                ? uah2(scene.roof.cost)
                : scene.roof.quantity === null
                  ? "покрівлю не вибрано"
                  : "ціну не задано"}
            </span>
          </p>
        )}
        {(many || scene.roof) && (
          <p className="mt-2 px-3 flex items-baseline justify-between gap-2 text-[13px] font-semibold">
            {scene.roof ? "Увесь будинок" : "Усі кімнати"}
            <span className="tabular-nums whitespace-nowrap">
              {scene.hasUnknownCost && "без невідомих цін: "}
              {uah2(scene.total)}
            </span>
          </p>
        )}
      </Panel>

      <Panel title={many ? `Матеріали: ${room.name}` : "Матеріали"} icon={<Layers size={18} />}>
        <ul className="space-y-4">
          {shown.map((s) => {
            const e = estimate.surfaces[s];
            const m = findMaterial(surfaces[s].materialId);
            if (!m)
              return (
                <li key={s} className="flex items-center justify-between gap-2">
                  <span className="text-[13px] text-ink-2">
                    {SURFACE_LABELS[s]}: немає матеріалу
                  </span>
                  <Button onClick={() => openMaterials(s)}>Вибрати</Button>
                </li>
              );
            return (
              <li key={s}>
                <div className="flex items-center gap-3">
                  <img
                    src={swatchUrl(m.pattern, surfaces[s].color)}
                    alt=""
                    className="size-10 shrink-0 rounded-lg border border-line object-cover"
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-medium">
                      {m.name}
                    </span>
                    <span className="block text-[12px] text-ink-2">
                      {SURFACE_LABELS[s]}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span className="block text-[13px] whitespace-nowrap">
                      {num2(e.areaWithReserve)} {MEASURE_LABELS[s]}
                    </span>
                    <span className="block text-[12px] text-accent-strong">
                      з +10&nbsp;%
                    </span>
                  </span>
                </div>
                <div className="mt-2">
                  <NumberField
                    key={room.id}
                    label="Ваша ціна за одиницю"
                    unit={`грн / ${UNIT_LABELS[m.unit]}`}
                    value={priceOf(surfaces[s])}
                    min={0}
                    max={1000000}
                    onCommit={(price) => setPrice(s, price)}
                    onClear={() => setPrice(s, null)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[12px] text-ink-2">
          Очистьте поле ціни, щоб повернути ціну з каталогу.
        </p>
      </Panel>
    </>
  );
}
