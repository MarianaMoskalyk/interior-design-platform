import { useState } from "react";
import type { ReactNode } from "react";
import {
  Armchair,
  BedDouble,
  Box,
  DoorOpen,
  Grid2x2,
  LampFloor,
  PlugZap,
  CookingPot,
  Bath,
  Plus,
  Search,
  Sofa,
  Sprout,
  SquareDashedBottom,
  Table2,
  Warehouse,
} from "lucide-react";
import { activeRoom, useRoomStore } from "../store/roomStore";
import { Button, Segmented } from "../ui";
import { catalog } from "../store/catalog";
import { GROUPS, isOpeningCategory } from "./catalogData";
import type { CatalogItem, ObjectGroup } from "./catalogData";
import MaterialsTab from "./MaterialsTab";
import RoofSection from "./RoofSection";
import UnderlaySection from "./UnderlaySection";
import { startItemDrag } from "./dnd";
import { useThumbnails } from "./thumbnails";
import { num2 } from "./format";
import { roomArea } from "./geometry";

const GROUP_ICONS = {
  sofas: Sofa,
  chairs: Armchair,
  tables: Table2,
  beds: BedDouble,
  storage: Warehouse,
  kitchen: CookingPot,
  bath: Bath,
  decor: LampFloor,
  electric: PlugZap,
};

function ItemIcon({ item }: { item: CatalogItem }) {
  const Icon =
    item.category === "door"
      ? DoorOpen
      : item.category === "window"
        ? Grid2x2
        : item.category === "opening"
          ? SquareDashedBottom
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
            {isOpeningCategory(item.category)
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

function Structures({ onAddRoom }: { onAddRoom: () => void }) {
  const rooms = useRoomStore((s) => s.rooms);
  const active = useRoomStore(activeRoom);
  const setActiveRoom = useRoomStore((s) => s.setActiveRoom);
  const select = useRoomStore((s) => s.select);
  return (
    <>
      <h3 className="mb-2 text-[13px] font-semibold">Кімнати</h3>
      <ul className="space-y-1.5">
        {rooms.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              aria-pressed={r.id === active.id}
              onClick={() => {
                select(null);
                setActiveRoom(r.id);
              }}
              className={`w-full px-3 py-2 flex items-baseline justify-between gap-2 rounded-control border text-left text-[13px] ${
                r.id === active.id
                  ? "border-accent bg-accent-soft"
                  : "border-line hover:border-accent-line"
              }`}
            >
              <span className="min-w-0 truncate font-medium">{r.name}</span>
              <span className="shrink-0 text-ink-2 tabular-nums">
                {num2(roomArea(r))} м²
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Button className="w-full mt-2" onClick={onAddRoom}>
        <Plus size={16} /> Додати кімнату
      </Button>
      <SectionTitle>Підкладка плану</SectionTitle>
      <UnderlaySection />
      <SectionTitle>Дах</SectionTitle>
      <RoofSection />
      <SectionTitle>Двері</SectionTitle>
      <ItemGrid
        items={catalog.openings.filter((o) => o.category === "door")}
      />
      <SectionTitle>Вікна</SectionTitle>
      <ItemGrid
        items={catalog.openings.filter((o) => o.category === "window")}
      />
      <SectionTitle>Отвори й проходи</SectionTitle>
      <ItemGrid
        items={catalog.openings.filter((o) => o.category === "opening")}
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

export default function LeftPanel(props: { onAddRoom: () => void }) {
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
