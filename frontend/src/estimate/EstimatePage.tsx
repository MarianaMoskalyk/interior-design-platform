import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Download,
  LoaderCircle,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  TriangleAlert,
} from "lucide-react";
import { ApiError, api } from "../api/client";
import { emptyProject } from "../api/projectData";
import type { ProjectDto } from "../api/projectData";
import { SURFACE_LABELS } from "../editor/catalogData";
import { num, num2, uah2 } from "../editor/format";
import AppShell from "../projects/AppShell";
import { toCard } from "../projects/projectList";
import type { ProjectCard } from "../projects/projectList";
import { noteAuthError } from "../store/auth";
import { loadCatalog } from "../store/catalog";
import { Button } from "../ui";
import { buildEstimate, fileName, toCsv, totalLabel } from "./estimateList";
import type { EstimateList, ItemRow } from "./estimateList";

interface Loaded {
  cards: ProjectCard[];
  catalogOk: boolean;
}

async function load(): Promise<Loaded> {
  const [dtos, catalogOk] = await Promise.all([
    api<ProjectDto[]>("/projects"),
    loadCatalog(),
  ]);
  const cards = dtos
    .map(toCard)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return { cards, catalogOk };
}

export default function EstimatePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);

  const showError = (e: unknown) => {
    noteAuthError(e);
    setError(e instanceof ApiError ? e.message : "Сталася помилка");
  };

  useEffect(() => {
    let active = true;
    load().then(
      (next) => active && setData(next),
      (e: unknown) => active && showError(e),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const dto = await api<ProjectDto>("/projects", "POST", emptyProject());
      navigate(`/projects/${encodeURIComponent(dto.id)}`);
    } catch (e) {
      showError(e);
      setBusy(false);
    }
  };

  const cards = data?.cards;
  // Без номера в адресі показуємо проєкт, який змінювали останнім.
  const card = id ? cards?.find((c) => c.id === id) : cards?.[0];
  const estimate = useMemo(
    () => (card?.scene ? buildEstimate(card.scene) : null),
    [card],
  );

  return (
    <AppShell
      active="estimate"
      isFirst={cards?.length === 0}
      creating={busy}
      onCreate={() => void create()}
      onError={showError}
      search={
        !!cards?.length && (
          <select
            aria-label="Проєкт"
            value={card?.id ?? ""}
            onChange={(e) =>
              navigate(`/estimate/${encodeURIComponent(e.target.value)}`)
            }
            className="w-full h-11 px-3 rounded-control border border-line bg-canvas text-[14px]"
          >
            {!card && <option value="">Виберіть проєкт</option>}
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )
      }
    >
      <h1 className="text-[26px] lg:text-[30px] font-bold leading-tight">
        Кошторис
      </h1>

      {error && (
        <div
          role="alert"
          className="print:hidden mt-4 px-4 py-2.5 flex flex-wrap items-center gap-3 rounded-control border border-danger/40 bg-danger-soft text-[13px] text-danger"
        >
          {error}
          {!data && (
            <Button
              onClick={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
            >
              Спробувати ще раз
            </Button>
          )}
        </div>
      )}

      {!data && !error && (
        <p
          role="status"
          className="mt-6 flex items-center gap-3 text-[14px] text-ink-2"
        >
          <LoaderCircle
            size={20}
            className="animate-spin text-accent motion-reduce:animate-none"
          />
          Завантаження…
        </p>
      )}

      {cards?.length === 0 && (
        <section className="mt-6 py-12 px-4 rounded-panel border border-line bg-canvas text-center">
          <ReceiptText size={40} strokeWidth={1.6} className="mx-auto mb-3 text-accent" />
          <h2 className="text-[17px] font-semibold">Рахувати поки нічого</h2>
          <p className="mt-1 mb-4 text-[13px] text-ink-2">
            Створіть проєкт, і тут з'явиться його кошторис.
          </p>
          <Button variant="brand" disabled={busy} onClick={() => void create()} className="h-11 px-8">
            <Plus size={18} /> Новий проєкт
          </Button>
        </section>
      )}

      {!!cards?.length && !card && (
        <p role="alert" className="mt-6 text-[14px]">
          Проєкт не знайдено. Виберіть інший зі списку вгорі.
        </p>
      )}

      {card && !estimate && (
        <p role="alert" className="mt-6 text-[14px] text-danger">
          Дані проєкту «{card.name}» пошкоджено, тому порахувати його не вдалося.
        </p>
      )}

      {card?.scene && estimate && (
        <Content
          card={card}
          size={card.scene.dimensions}
          estimate={estimate}
          catalogOk={data!.catalogOk}
        />
      )}
    </AppShell>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Warning({ children }: { children: string }) {
  return (
    <p className="mt-4 px-4 py-2.5 flex items-center gap-2.5 rounded-control bg-warn-soft text-[13px] text-warn">
      <TriangleAlert size={17} className="shrink-0" />
      {children}
    </p>
  );
}

const TH = "py-2.5 px-3 font-medium text-ink-2";
const TD = "py-3 px-3";
const TABLE = "overflow-x-auto print:overflow-visible rounded-panel border border-line";

function Content({
  card,
  size,
  estimate: e,
  catalogOk,
}: {
  card: ProjectCard;
  size: { length: number; width: number; height: number };
  estimate: EstimateList;
  catalogOk: boolean;
}) {
  return (
    <>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="mr-auto text-[14px] text-ink-2">
          <span className="font-semibold text-ink">{card.name}</span>, кімната{" "}
          {num(size.length)} × {num(size.width)} м, висота {num(size.height)} м
        </p>
        <div className="print:hidden flex flex-wrap gap-2">
          <Link
            to={`/projects/${encodeURIComponent(card.id)}`}
            className="h-9 px-3 inline-flex items-center gap-2 rounded-control border border-line text-[13px] font-medium hover:border-accent-line hover:bg-accent-soft"
          >
            <Pencil size={16} /> Відкрити в редакторі
          </Link>
          <Button onClick={() => download(fileName(card.name), toCsv(card.name, e))}>
            <Download size={16} /> Для Excel
          </Button>
          <Button onClick={() => window.print()}>
            <Printer size={16} /> Друк або PDF
          </Button>
        </div>
      </div>

      {!catalogOk && (
        <Warning>
          Каталог недоступний, тому ціни вбудовані й можуть відрізнятися.
        </Warning>
      )}
      {e.hasMissing && (
        <Warning>
          Не для всіх поверхонь вибрано матеріал. Виберіть його в редакторі.
        </Warning>
      )}
      {e.hasUnknownCost && (
        <Warning>
          Є матеріал без ціни, тому він не входить у суму. Впишіть ціну в редакторі.
        </Warning>
      )}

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
            </tr>
          </thead>
          <tbody>
            {e.materials.map((m) => (
              <tr key={m.surface} className="border-t border-line">
                <th className={`${TD} text-left font-medium`}>
                  {SURFACE_LABELS[m.surface]}
                </th>
                <td className={TD}>
                  {m.material ?? <span className="text-ink-2">Не вибрано</span>}
                </td>
                <td className={`${TD} text-right whitespace-nowrap`}>
                  {num2(m.area)} м²
                </td>
                <td className={`${TD} text-right whitespace-nowrap`}>
                  {num2(m.areaWithReserve)} м²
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 px-4 py-3 flex flex-wrap items-baseline justify-between gap-x-4 rounded-panel bg-accent-soft font-semibold text-accent-strong">
        <span className="text-[15px]">{totalLabel(e)}</span>
        <span className="text-[22px] tabular-nums whitespace-nowrap">
          {uah2(e.total)}
        </span>
      </p>
      <p className="mt-2 text-[13px] text-ink-2">
        Від площі стін віднято двері та вікна: {num2(e.openingsArea)} м².
        Кількість округлено до цілої одиниці. Меблі й роботу не враховано.
      </p>

      <Items title="Меблі та декор" rows={e.items} empty="У кімнаті ще немає предметів." />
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
