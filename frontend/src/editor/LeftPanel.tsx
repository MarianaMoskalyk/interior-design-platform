import { useState } from "react";
import type { ReactNode } from "react";
import {
  Armchair,
  BedDouble,
  Box,
  DoorOpen,
  Grid2x2,
  LampFloor,
  Ruler,
  Search,
  Sofa,
  Sprout,
  Table2,
  Warehouse,
} from "lucide-react";
import { useRoomStore } from "../store/roomStore";
import { Button, Segmented } from "../ui";
import { catalog } from "../store/catalog";
import type { CatalogItem, ObjectGroup } from "./catalogData";
import MaterialsTab from "./MaterialsTab";
import { startItemDrag } from "./dnd";
import { useThumbnails } from "./thumbnails";
import { num } from "./format";

const GROUPS: { value: ObjectGroup | "all"; label: string }[] = [
  { value: "all", label: "Усі" },
  { value: "sofas", label: "Дивани" },
  { value: "chairs", label: "Крісла й стільці" },
  { value: "tables", label: "Столи" },
  { value: "beds", label: "Ліжка" },
  { value: "storage", label: "Шафи" },
  { value: "decor", label: "Декор" },
];

const GROUP_ICONS = {
  sofas: Sofa,
  chairs: Armchair,
  tables: Table2,
  beds: BedDouble,
  storage: Warehouse,
  decor: LampFloor,
};

function ItemIcon({ item }: { item: CatalogItem }) {
  const Icon =
    item.category === "door"
      ? DoorOpen
      : item.category === "window"
        ? Grid2x2
        : item.id === "plant"
          ? Sprout
          : item.group
            ? GROUP_ICONS[item.group]
            : Box;
  return <Icon size={34} strokeWidth={1.4} />;
}

function ItemGrid({ items }: { items: CatalogItem[] }) {
  const addItem = useRoomStore((s) => s.addItem);
  const thumbs = useThumbnails();
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          draggable
          onDragStart={(e) => startItemDrag(e, item)}
          onClick={() => addItem(item)}
          title={`Додати: ${item.name}`}
          className="text-left rounded-xl border border-line p-2.5 transition-colors hover:border-accent"
        >
          <span className="h-20 mb-2 grid place-items-center overflow-hidden rounded-lg bg-canvas text-ink-2">
            {thumbs[item.id] ? (
              <img
                src={thumbs[item.id]}
                alt=""
                draggable={false}
                className="h-20 w-full object-contain"
              />
            ) : (
              <ItemIcon item={item} />
            )}
          </span>
          <span className="block text-[13px] font-medium leading-tight">
            {item.name}
          </span>
          <span className="block mt-0.5 text-[12px] text-ink-3 tabular-nums">
            {item.category === "door" || item.category === "window"
              ? `${item.width} × ${item.height} см`
              : `${item.width} × ${item.depth} × ${item.height} см`}
          </span>
        </button>
      ))}
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mt-5 mb-2 text-[13px] font-semibold">{children}</h3>;
}

function Structures({ onEditRoom }: { onEditRoom: () => void }) {
  const { length, width, height } = useRoomStore((s) => s.dimensions);
  return (
    <>
      <div className="rounded-xl border border-line p-3">
        <p className="text-[13px] font-semibold">Кімната</p>
        <p className="mt-1 mb-3 text-[13px] text-ink-2 tabular-nums">
          {num(length)} × {num(width)} м, висота {num(height)} м
        </p>
        <Button className="w-full" onClick={onEditRoom}>
          <Ruler size={16} /> Змінити розміри
        </Button>
      </div>
      <SectionTitle>Двері</SectionTitle>
      <ItemGrid
        items={catalog.openings.filter((o) => o.category === "door")}
      />
      <SectionTitle>Вікна</SectionTitle>
      <ItemGrid
        items={catalog.openings.filter((o) => o.category === "window")}
      />
    </>
  );
}

function Objects() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<ObjectGroup | "all">("all");
  const q = query.trim().toLocaleLowerCase("uk");
  const items = catalog.objects.filter(
    (o) =>
      (group === "all" || o.group === group) &&
      o.name.toLocaleLowerCase("uk").includes(q),
  );
  return (
    <>
      <label className="h-10 px-3 mb-3 flex items-center gap-2 rounded-control border border-line focus-within:border-accent">
        <Search size={16} className="text-ink-3" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Пошук об'єктів…"
          aria-label="Пошук об'єктів"
          className="flex-1 min-w-0 bg-transparent text-[13px] outline-none placeholder:text-ink-3"
        />
      </label>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {GROUPS.map((g) => (
          <button
            key={g.value}
            type="button"
            aria-pressed={group === g.value}
            onClick={() => setGroup(g.value)}
            className={`h-7 px-2.5 rounded-full text-[12px] font-medium border transition-colors ${
              group === g.value
                ? "bg-accent border-accent text-white"
                : "border-line text-ink-2 hover:border-accent-line"
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>
      {items.length ? (
        <ItemGrid items={items} />
      ) : (
        <p className="py-8 text-center text-[13px] text-ink-2">
          Нічого не знайдено. Змініть запит або розділ.
        </p>
      )}
    </>
  );
}

export default function LeftPanel(props: { onEditRoom: () => void }) {
  const tab = useRoomStore((s) => s.leftTab);
  const setTab = useRoomStore((s) => s.setLeftTab);
  return (
    <aside
      aria-label="Каталог"
      className="min-h-0 flex flex-col rounded-panel border border-line bg-surface"
    >
      <div className="p-3">
        <Segmented
          label="Розділ каталогу"
          value={tab}
          onChange={setTab}
          options={[
            { value: "structures", label: "Конструкції" },
            { value: "objects", label: "Об'єкти" },
            { value: "materials", label: "Матеріали" },
          ]}
        />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3">
        {tab === "structures" && <Structures {...props} />}
        {tab === "objects" && <Objects />}
        {tab === "materials" && <MaterialsTab />}
      </div>
    </aside>
  );
}
