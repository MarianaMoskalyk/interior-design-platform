import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Download,
  LoaderCircle,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
} from "lucide-react";
import { ApiError, api } from "../api/client";
import type { ProjectDto } from "../api/projectData";
import { roomsText } from "../editor/format";
import type { Room } from "../store/roomStore";
import AppShell from "../projects/AppShell";
import { toCard } from "../projects/projectList";
import type { ProjectCard } from "../projects/projectList";
import { useCreateProject } from "../projects/useCreateProject";
import { noteAuthError } from "../store/auth";
import { loadCatalog } from "../store/catalog";
import { Button } from "../ui";
import { EstimateTables, Warning } from "./EstimateTables";
import { ShoppingSection } from "./ShoppingSection";
import { buildEstimate, fileName, toCsv } from "./estimateList";
import type { EstimateList } from "./estimateList";
import { DEFAULT_PRICING, REGIONS } from "../calc/labor";
import type { Pricing, RegionId } from "../calc/labor";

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

  const { busy, create } = useCreateProject(showError);

  const cards = data?.cards;
  // Без номера в адресі показуємо проєкт, який змінювали останнім.
  const card = id ? cards?.find((c) => c.id === id) : cards?.[0];
  // Регіон і робота змінюються тут же; зберігаємо окремо від сцени.
  const [pricing, setPricing] = useState<Record<string, Pricing>>({});
  const current = card ? (pricing[card.id] ?? card.pricing) : DEFAULT_PRICING;
  const estimate = useMemo(
    () => (card?.scene ? buildEstimate(card.scene, current) : null),
    [card, current],
  );
  const changePricing = (next: Pricing) => {
    if (!card) return;
    setPricing((all) => ({ ...all, [card.id]: next }));
    api(`/projects/${encodeURIComponent(card.id)}/pricing`, "PUT", next).catch(showError);
  };

  return (
    <AppShell
      active="estimate"
      isFirst={cards?.length === 0}
      creating={busy}
      onCreate={create}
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
          <Button variant="brand" disabled={busy} onClick={create} className="h-11 px-8">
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
          pricing={current}
          onPricing={changePricing}
          card={card}
          rooms={card.scene.rooms}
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

function Content({
  pricing,
  onPricing,
  card,
  rooms,
  estimate: e,
  catalogOk,
}: {
  pricing: Pricing;
  onPricing: (p: Pricing) => void;
  card: ProjectCard;
  rooms: Room[];
  estimate: EstimateList;
  catalogOk: boolean;
}) {
  return (
    <>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="mr-auto text-[14px] text-ink-2">
          <span className="font-semibold text-ink">{card.name}</span>,{" "}
          {roomsText(rooms)}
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

      <div className="print:hidden mt-4 flex flex-wrap items-end gap-x-5 gap-y-2">
        <label className="block">
          <span className="block mb-1 text-[12px] text-ink-2">Регіон</span>
          <select
            value={pricing.region}
            onChange={(ev) => onPricing({ ...pricing, region: ev.target.value as RegionId })}
            className="h-9 px-2.5 rounded-control border border-line bg-surface text-[13px]"
          >
            {REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="h-9 flex items-center gap-2 text-[14px] cursor-pointer">
          <input
            type="checkbox"
            checked={pricing.labor}
            onChange={(ev) => onPricing({ ...pricing, labor: ev.target.checked })}
            className="size-4 accent-accent"
          />
          Рахувати роботу майстрів
        </label>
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

      <EstimateTables estimate={e} />
      <ShoppingSection
        key={card.id}
        projectId={card.id}
        estimate={e}
        initial={card.shopping}
      />
    </>
  );
}
