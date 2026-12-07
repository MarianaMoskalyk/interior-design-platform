import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DraftingCompass, LoaderCircle, Pencil, Printer } from "lucide-react";
import { ApiError, api } from "../api/client";
import type { ProjectDto, SavedScene } from "../api/projectData";
import { num2 } from "../editor/format";
import AppShell from "../projects/AppShell";
import { toCard } from "../projects/projectList";
import type { ProjectCard } from "../projects/projectList";
import { useCreateProject } from "../projects/useCreateProject";
import { noteAuthError } from "../store/auth";
import { loadCatalog } from "../store/catalog";
import { contentOf } from "../store/floors";
import { Button } from "../ui";
import PlanSheet from "./PlanSheet";
import type { SheetKind } from "./PlanSheet";
import { electricRows, furnitureRows, openingRows } from "./sheets";

const SHEETS: { kind: SheetKind; title: string; note: string }[] = [
  {
    kind: "measure",
    title: "Обмірний план",
    note: "Внутрішні розміри стін і ширина прорізів у сантиметрах. Позначки прорізів — у відомості нижче.",
  },
  {
    kind: "furniture",
    title: "План розстановки меблів",
    note: "Номери відповідають специфікації меблів.",
  },
  {
    kind: "electric",
    title: "План електрики",
    note: "Біля кожної точки — висота її центру від підлоги, см.",
  },
];

const TH = "py-2 px-3 font-medium text-ink-2 text-left";
const TD = "py-2 px-3";

async function load() {
  const [dtos] = await Promise.all([api<ProjectDto[]>("/projects"), loadCatalog()]);
  return dtos.map(toCard).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Креслення для майстрів: аркуші кожного поверху, готові до друку чи PDF. */
export default function DrawingsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [cards, setCards] = useState<ProjectCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showError = (e: unknown) => {
    noteAuthError(e);
    setError(e instanceof ApiError ? e.message : "Сталася помилка");
  };

  useEffect(() => {
    let active = true;
    load().then(
      (next) => active && setCards(next),
      (e: unknown) => active && showError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  const { busy, create } = useCreateProject(showError);
  const card = id ? cards?.find((c) => c.id === id) : cards?.[0];

  return (
    <AppShell
      active="drawings"
      isFirst={cards?.length === 0}
      creating={busy}
      onCreate={create}
      onError={showError}
      search={
        !!cards?.length && (
          <select
            aria-label="Проєкт"
            value={card?.id ?? ""}
            onChange={(e) => navigate(`/drawings/${encodeURIComponent(e.target.value)}`)}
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
      <h1 className="text-[26px] lg:text-[30px] font-bold leading-tight print:hidden">
        Креслення
      </h1>
      {error && (
        <p role="alert" className="mt-4 text-[14px] text-danger">
          {error}
        </p>
      )}
      {!cards && !error && (
        <p role="status" className="mt-6 flex items-center gap-3 text-[14px] text-ink-2">
          <LoaderCircle size={20} className="animate-spin text-accent motion-reduce:animate-none" />
          Завантаження…
        </p>
      )}
      {cards?.length === 0 && (
        <section className="mt-6 py-12 px-4 rounded-panel border border-line bg-canvas text-center">
          <DraftingCompass size={40} strokeWidth={1.6} className="mx-auto mb-3 text-accent" />
          <h2 className="text-[17px] font-semibold">Креслити поки нічого</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            Створіть проєкт, і тут з'являться його креслення.
          </p>
        </section>
      )}
      {!!cards?.length && !card && (
        <p role="alert" className="mt-6 text-[14px]">
          Проєкт не знайдено. Виберіть інший зі списку вгорі.
        </p>
      )}
      {card && !card.scene && (
        <p role="alert" className="mt-6 text-[14px] text-danger">
          Дані проєкту «{card.name}» пошкоджено, тому накреслити його не вдалося.
        </p>
      )}
      {card?.scene && <Drawings card={card} scene={card.scene} />}
    </AppShell>
  );
}

function Sheet({
  title,
  subtitle,
  note,
  children,
}: {
  title: string;
  subtitle: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-6 rounded-panel border border-line bg-white p-4 print:mt-0 print:border-0 print:p-0 print:break-after-page">
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line pb-2">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        <span className="text-[13px] text-ink-2">{subtitle}</span>
      </header>
      {children}
      {note && <p className="mt-2 text-[12px] text-ink-2">{note}</p>}
    </section>
  );
}

function Drawings({ card, scene }: { card: ProjectCard; scene: SavedScene }) {
  const date = new Date().toLocaleDateString("uk-UA");
  return (
    <>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-3 print:hidden">
        <p className="mr-auto text-[14px] text-ink-2">
          <span className="font-semibold text-ink">{card.name}</span>: по три аркуші на
          поверх і таблиці для майстрів.
        </p>
        <Link
          to={`/projects/${encodeURIComponent(card.id)}`}
          className="h-9 px-3 inline-flex items-center gap-2 rounded-control border border-line text-[13px] font-medium hover:border-accent-line hover:bg-accent-soft"
        >
          <Pencil size={16} /> Відкрити в редакторі
        </Link>
        <Button onClick={() => window.print()}>
          <Printer size={16} /> Друк або PDF
        </Button>
      </div>

      {scene.floors.map((floor) => {
        const { rooms, openings, objects } = contentOf(scene, floor.id);
        if (!rooms.length) return null;
        const marks = openingRows(openings, rooms);
        const furniture = furnitureRows(objects, rooms);
        const electric = electricRows(objects, rooms);
        const place = scene.floors.length > 1 ? `${card.name} · ${floor.name}` : card.name;
        return (
          <div key={floor.id}>
            {SHEETS.map((s) => (
              <Sheet key={s.kind} title={s.title} subtitle={`${place} · ${date}`} note={s.note}>
                <PlanSheet
                  kind={s.kind}
                  rooms={rooms}
                  openings={openings}
                  objects={objects}
                  openingMarks={marks}
                  furnitureMarks={furniture}
                />
                {s.kind === "furniture" && furniture.length === 0 && (
                  <p className="mt-2 text-[13px] text-ink-2">Меблів на цьому поверсі немає.</p>
                )}
                {s.kind === "electric" && electric.length === 0 && (
                  <p className="mt-2 text-[13px] text-ink-2">
                    Розеток і вимикачів ще немає. Додайте їх в редакторі: «Об'єкти» → «Електрика».
                  </p>
                )}
              </Sheet>
            ))}

            <Sheet title="Відомості й специфікації" subtitle={`${place} · ${date}`}>
              <h3 className="mt-2 mb-1.5 text-[14px] font-semibold">Відомість прорізів</h3>
              <Table
                head={["Позн.", "Назва", "Ширина × висота, см", "Від підлоги, см", "Кімната, стіна"]}
                rows={marks.map((m) => [
                  m.mark,
                  m.name,
                  `${m.width} × ${m.height}`,
                  m.sill ? String(m.sill) : "—",
                  `${m.room}, стіна ${m.wall}`,
                ])}
                empty="Прорізів немає."
              />
              <h3 className="mt-4 mb-1.5 text-[14px] font-semibold">Специфікація меблів</h3>
              <Table
                head={["№", "Назва", "Ш × Г × В, см", "Кімната"]}
                rows={furniture.map((f) => [String(f.mark), f.name, f.size, f.room])}
                empty="Меблів немає."
              />
              <h3 className="mt-4 mb-1.5 text-[14px] font-semibold">Електроточки</h3>
              <Table
                head={["Кімната", "Розетки", "Подвійні розетки", "Вимикачі", "Світильники"]}
                rows={electric.map((e) => [
                  e.room,
                  String(e.sockets),
                  String(e.doubles),
                  String(e.switches),
                  String(e.lamps),
                ])}
                empty="Електроточок немає."
              />
              <h3 className="mt-4 mb-1.5 text-[14px] font-semibold">Кімнати</h3>
              <Table
                head={["Кімната", "Висота стелі, м"]}
                rows={rooms.map((r) => [r.name, num2(r.height)])}
                empty=""
              />
            </Sheet>
          </div>
        );
      })}
    </>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: string[][]; empty: string }) {
  if (!rows.length) return <p className="text-[13px] text-ink-2">{empty}</p>;
  return (
    <div className="overflow-x-auto print:overflow-visible rounded-control border border-line">
      <table className="w-full text-[13px] tabular-nums">
        <thead className="bg-canvas">
          <tr>
            {head.map((h) => (
              <th key={h} className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.map((c, j) => (
                <td key={j} className={TD}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
