import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Box, Pencil, Search, TriangleAlert } from "lucide-react";
import { ApiError } from "../api/client";
import {
  GROUPS,
  SURFACE_LABELS,
  UNIT_LABELS,
  isOpeningCategory,
} from "../editor/catalogData";
import type { CatalogItem, Material } from "../editor/catalogData";
import { num, uah } from "../editor/format";
import { useThumbnails } from "../editor/thumbnails";
import AppShell from "../projects/AppShell";
import { useCreateProject } from "../projects/useCreateProject";
import { noteAuthError, useAuth } from "../store/auth";
import { catalog, loadCatalog } from "../store/catalog";
import { swatchUrl } from "../store/textures";
import { Segmented } from "../ui";
import { filterItems, filterMaterials } from "./filter";
import type { ItemFilter, MaterialFilter } from "./filter";

type Data = typeof catalog;
type Tab = "items" | "materials";

const ITEM_FILTERS: { value: ItemFilter; label: string }[] = [
  ...GROUPS,
  { value: "door", label: "Двері" },
  { value: "window", label: "Вікна" },
  { value: "opening", label: "Отвори" },
];
const MATERIAL_FILTERS: { value: MaterialFilter; label: string }[] = [
  { value: "all", label: "Усі" },
  { value: "floor", label: SURFACE_LABELS.floor },
  { value: "wall", label: SURFACE_LABELS.wall },
  { value: "tile", label: SURFACE_LABELS.tile },
  { value: "ceiling", label: SURFACE_LABELS.ceiling },
  { value: "baseboard", label: SURFACE_LABELS.baseboard },
];

const GRID = "grid gap-4 grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]";
const CARD = "p-3 rounded-panel border border-line bg-surface";

export default function CatalogPage() {
  const isAdmin = useAuth((s) => s.user?.role === "admin");
  const [data, setData] = useState<Data | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("items");
  const [query, setQuery] = useState("");
  const [itemFilter, setItemFilter] = useState<ItemFilter>("all");
  const [materialFilter, setMaterialFilter] = useState<MaterialFilter>("all");

  const showError = (e: unknown) => {
    noteAuthError(e);
    setError(e instanceof ApiError ? e.message : "Сталася помилка");
  };
  const { busy, create } = useCreateProject(showError);

  useEffect(() => {
    let active = true;
    void loadCatalog().then((ok) => {
      if (!active) return;
      setOffline(!ok);
      setData({ ...catalog });
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell
      active="catalog"
      isFirst={false}
      creating={busy}
      onCreate={create}
      onError={showError}
      search={
        <label className="h-11 px-3.5 flex items-center gap-2.5 rounded-control border border-line bg-canvas focus-within:border-accent">
          <Search size={18} className="shrink-0 text-ink-3" />
          <input
            type="search"
            aria-label="Пошук у каталозі"
            placeholder="Пошук у каталозі…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 min-w-0 bg-transparent text-[14px] outline-none placeholder:text-ink-3"
          />
        </label>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[26px] lg:text-[30px] font-bold leading-tight">
          Каталог
        </h1>
        {isAdmin && (
          <Link
            to="/admin"
            className="h-9 px-3 inline-flex items-center gap-2 rounded-control border border-line text-[13px] font-medium hover:border-accent-line hover:bg-accent-soft"
          >
            <Pencil size={16} /> Змінити каталог
          </Link>
        )}
      </div>
      <p className="mt-1.5 text-[14px] text-ink-2">
        Усе, що можна додати до кімнати в редакторі.
      </p>

      {error && (
        <p
          role="alert"
          className="mt-4 px-4 py-2.5 rounded-control border border-danger/40 bg-danger-soft text-[13px] text-danger"
        >
          {error}
        </p>
      )}
      {offline && (
        <p className="mt-4 px-4 py-2.5 flex items-center gap-2.5 rounded-control bg-warn-soft text-[13px] text-warn">
          <TriangleAlert size={17} className="shrink-0" />
          Сервер недоступний. Показано вбудований каталог, ціни можуть
          відрізнятися.
        </p>
      )}

      <Segmented
        label="Розділ каталогу"
        value={tab}
        onChange={setTab}
        className="mt-5 mb-4 sm:max-w-80"
        options={[
          { value: "items", label: "Об'єкти" },
          { value: "materials", label: "Матеріали" },
        ]}
      />

      {!data ? (
        <p role="status" className="py-10 text-center text-[14px] text-ink-2">
          Завантаження…
        </p>
      ) : tab === "items" ? (
        <>
          <Chips options={ITEM_FILTERS} value={itemFilter} onChange={setItemFilter} />
          <Items
            data={data}
            shown={filterItems(
              [...data.objects, ...data.openings],
              query,
              itemFilter,
            )}
          />
        </>
      ) : (
        <>
          <Chips options={MATERIAL_FILTERS} value={materialFilter} onChange={setMaterialFilter} />
          <Materials
            shown={filterMaterials(data.materials, query, materialFilter)}
          />
        </>
      )}
    </AppShell>
  );
}

function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label="Категорія" className="mb-5 flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`h-9 px-3.5 rounded-full border text-[13px] font-medium transition-colors ${
            o.value === value
              ? "bg-accent border-accent text-white"
              : "border-line text-ink-2 hover:border-accent-line"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const Nothing = () => (
  <p role="status" className="py-10 text-center text-[14px] text-ink-2">
    Нічого не знайдено. Змініть пошук або категорію.
  </p>
);

function Items({ data, shown }: { data: Data; shown: CatalogItem[] }) {
  const thumbs = useThumbnails(data.objects);
  if (!shown.length) return <Nothing />;
  return (
    <ul className={GRID}>
      {shown.map((i) => {
        const flat = isOpeningCategory(i.category);
        return (
          <li key={i.id} className={CARD}>
            <span className="mb-3 w-full aspect-[4/3] grid place-items-center overflow-hidden rounded-control bg-canvas text-ink-3">
              {thumbs[i.id] ? (
                <img src={thumbs[i.id]} alt="" className="size-full object-contain" />
              ) : (
                <Box size={34} strokeWidth={1.4} />
              )}
            </span>
            <h2 className="text-[15px] font-semibold break-words">{i.name}</h2>
            <p className="mt-0.5 text-[13px] text-ink-2 tabular-nums">
              {(flat ? [i.width, i.height] : [i.width, i.depth, i.height])
                .map(num)
                .join(" × ")}{" "}
              см
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function Materials({ shown }: { shown: Material[] }) {
  if (!shown.length) return <Nothing />;
  return (
    <ul className={GRID}>
      {shown.map((m) => (
        <MaterialCard key={m.id} material={m} />
      ))}
    </ul>
  );
}

function MaterialCard({ material: m }: { material: Material }) {
  const [color, setColor] = useState(m.colors[0]);
  return (
    <li className={CARD}>
      <img
        src={swatchUrl(m.pattern, color)}
        alt=""
        className="mb-3 w-full aspect-[4/3] rounded-control border border-line object-cover"
      />
      <h2 className="text-[15px] font-semibold break-words">{m.name}</h2>
      <p className="mt-0.5 text-[13px] text-ink-2 tabular-nums">
        {SURFACE_LABELS[m.surface_type]}
        {m.unit === "piece"
          ? `, планка ${num(m.coverage_per_unit)} м`
          : m.unit !== "m2" &&
            `, 1 ${UNIT_LABELS[m.unit]} на ${num(m.coverage_per_unit)} м²`}
      </p>
      <p className="mt-1.5 text-[14px] font-semibold tabular-nums">
        {m.price_per_unit === null
          ? "Ціну не задано"
          : `${uah(m.price_per_unit)} / ${UNIT_LABELS[m.unit]}`}
      </p>
      {m.colors.length > 1 && (
        <div role="group" aria-label={`Колір: ${m.name}`} className="mt-2.5 flex flex-wrap gap-1.5">
          {m.colors.map((c, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Колір ${i + 1}`}
              aria-pressed={c === color}
              onClick={() => setColor(c)}
              style={{ backgroundColor: c }}
              className={`size-7 rounded-full border border-ink-3/40 ${
                c === color ? "ring-2 ring-accent ring-offset-2" : ""
              }`}
            />
          ))}
        </div>
      )}
    </li>
  );
}
