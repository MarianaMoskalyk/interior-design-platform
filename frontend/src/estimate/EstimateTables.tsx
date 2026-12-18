import { TriangleAlert } from "lucide-react";
import { MEASURE_LABELS, SURFACE_LABELS } from "../editor/catalogData";
import { num, num2, uah2 } from "../editor/format";
import { totalLabel, workLabel } from "./estimateList";
import type { EstimateList, ItemRow } from "./estimateList";

export function Warning({ children }: { children: string }) {
  return (
    <p className="mt-4 px-4 py-2.5 flex items-center gap-2.5 rounded-control bg-warn-soft text-[13px] text-warn">
      <TriangleAlert size={17} className="shrink-0" />
      {children}
    </p>
  );
}

/** Коли зібрано ціни з backend/prisma/seed-data.ts; оновлюйте разом із ними. */
const PRICES_AS_OF = "кінець 2026 року";

const TH = "py-2.5 px-3 font-medium text-ink-2";
const TD = "py-3 px-3";
const TABLE = "overflow-x-auto print:overflow-visible rounded-panel border border-line";

/** Таблиці кошторису: для власника й для перегляду за посиланням. */
export function EstimateTables({ estimate: e }: { estimate: EstimateList }) {
  const labor = e.labor !== null;
  return (
    <>
      <h2 className="mt-6 mb-3 text-[17px] font-semibold">
        Матеріали для ремонту
      </h2>
      <div className={TABLE}>
        <table className="w-full min-w-[720px] print:min-w-0 text-[14px] tabular-nums">
          <thead className="bg-canvas text-[13px] text-left">
            <tr>
              <th className={TH}>Поверхня</th>
              <th className={TH}>Матеріал</th>
              <th className={`${TH} text-right`}>Площа</th>
              <th className={`${TH} text-right`}>Із запасом 10&nbsp;%</th>
              <th className={`${TH} text-right`}>Купити</th>
              <th className={`${TH} text-right`}>Ціна за одиницю</th>
              <th className={`${TH} text-right`}>Вартість</th>
              {labor && <th className={`${TH} text-right`}>Робота</th>}
            </tr>
          </thead>
          <tbody>
            {e.rooms.map((room) => [
              e.rooms.length > 1 && (
                <tr key={room.id} className="border-t border-line bg-canvas">
                  <th colSpan={6} className={`${TD} text-left font-semibold`}>
                    {room.name}, {num2(room.area)} м²
                  </th>
                  <td className={`${TD} text-right whitespace-nowrap font-semibold`}>
                    {uah2(room.total)}
                  </td>
                  {labor && (
                    <td className={`${TD} text-right whitespace-nowrap font-semibold`}>
                      {uah2(
                        e.materials
                          .filter((m) => m.roomId === room.id)
                          .reduce((n, m) => n + (m.labor ?? 0), 0),
                      )}
                    </td>
                  )}
                </tr>
              ),
              ...e.materials
                .filter((m) => m.roomId === room.id)
                .map((m) => (
              <tr key={`${room.id}:${m.surface}`} className="border-t border-line">
                <th className={`${TD} text-left font-medium`}>
                  {SURFACE_LABELS[m.surface]}
                  <span className="block text-[12px] font-normal text-ink-2">
                    {workLabel(m)}
                  </span>
                </th>
                <td className={TD}>
                  {m.material ?? <span className="text-ink-2">Не вибрано</span>}
                </td>
                <td className={`${TD} text-right whitespace-nowrap`}>
                  {num2(m.area)} {MEASURE_LABELS[m.surface]}
                </td>
                <td className={`${TD} text-right whitespace-nowrap`}>
                  {num2(m.areaWithReserve)} {MEASURE_LABELS[m.surface]}
                </td>
                <td className={`${TD} text-right whitespace-nowrap font-semibold`}>
                  {m.quantity === null ? "—" : `${num(m.quantity)} ${m.unit}`}
                </td>
                <td className={`${TD} text-right whitespace-nowrap`}>
                  {m.price === null
                    ? m.material
                      ? "Не задано"
                      : "—"
                    : uah2(m.price)}
                  {m.ownPrice && (
                    <span className="block text-[12px] text-ink-2">
                      ваша ціна
                    </span>
                  )}
                </td>
                <td className={`${TD} text-right whitespace-nowrap`}>
                  {m.cost === null ? "—" : uah2(m.cost)}
                </td>
                {labor && (
                  <td className={`${TD} text-right whitespace-nowrap`}>
                    {m.labor === null ? "—" : uah2(m.labor)}
                  </td>
                )}
              </tr>
                )),
            ])}
          </tbody>
        </table>
      </div>
      {labor && (
        <dl className="mt-3 px-4 py-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-panel border border-line text-[14px] tabular-nums">
          <dt>Матеріали</dt>
          <dd className="text-right">{uah2(e.total)}</dd>
          <dt>Робота майстрів ({e.region})</dt>
          <dd className="text-right">{uah2(e.labor!)}</dd>
        </dl>
      )}
      <p className="mt-3 px-4 py-3 flex flex-wrap items-baseline justify-between gap-x-4 rounded-panel bg-accent-soft font-semibold text-accent-strong">
        <span className="text-[15px]">
          {labor
            ? e.hasUnknownCost || e.hasMissing
              ? "Разом із роботою, неповна сума"
              : "Разом із роботою"
            : totalLabel(e)}
        </span>
        <span className="text-[22px] tabular-nums whitespace-nowrap">
          {uah2(e.grandTotal)}
        </span>
      </p>
      <p className="mt-2 text-[13px] text-ink-2">
        Від площі стін віднято двері та вікна: {num2(e.openingsArea)} м².
        Кількість = площа із запасом × шари ÷ покриття одиниці, округлено до цілої одиниці{e.rooms.length > 1 && " для кожної кімнати окремо"}. Шпалери в рулонах — смугами: висота з підрізанням 10 см, кратна рапорту.{" "}
        {labor
          ? "Робота — орієнтовні ставки за м² для регіону; меблі не враховано."
          : "Меблі й роботу не враховано."}
      </p>
      <p className="mt-1 text-[13px] text-ink-2">
        Ціни матеріалів — середні роздрібні в Україні на {PRICES_AS_OF}, крім
        позначених «ваша ціна». У магазинах вони можуть відрізнятися.
      </p>

      <Items title="Меблі та декор" rows={e.items} empty="Предметів ще немає." />
      <Items title="Двері та вікна" rows={e.openings} empty="Дверей і вікон немає." />
    </>
  );
}

function Items({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: ItemRow[];
  empty: string;
}) {
  return (
    <section className="break-inside-avoid">
      <h2 className="mt-8 mb-3 text-[17px] font-semibold">{title}</h2>
      {rows.length ? (
        <div className={TABLE}>
          <table className="w-full text-[14px] tabular-nums">
            <thead className="bg-canvas text-[13px] text-left">
              <tr>
                <th className={TH}>Назва</th>
                <th className={TH}>Розміри</th>
                <th className={`${TH} text-right`}>Кількість</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={`${r.name}:${r.width}:${r.depth}:${r.height}`}
                  className="border-t border-line"
                >
                  <th className={`${TD} text-left font-medium`}>{r.name}</th>
                  <td className={`${TD} text-ink-2`}>
                    {[r.width, r.depth, r.height]
                      .filter((n) => n !== null)
                      .map(num)
                      .join(" × ")}{" "}
                    см
                  </td>
                  <td className={`${TD} text-right whitespace-nowrap`}>
                    {r.count} шт.
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-[14px] text-ink-2">{empty}</p>
      )}
    </section>
  );
}
