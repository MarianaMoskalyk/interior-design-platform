import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Layers,
  Pencil,
  Plus,
  Search,
  Sofa,
  Trash2,
  Users,
} from "lucide-react";
import { ApiError, api } from "../api/client";
import type { CatalogItem, Material } from "../editor/catalogData";
import { num, uah } from "../editor/format";
import { useThumbnails } from "../editor/thumbnails";
import { noteAuthError, useAuth } from "../store/auth";
import { catalog, loadCatalog } from "../store/catalog";
import { swatchUrl } from "../store/textures";
import { Button, IconButton, Logo, Modal, Segmented } from "../ui";
import { ItemDialog, MaterialDialog } from "./EditDialogs";
import {
  CATEGORY_LABELS,
  SURFACE_LABELS,
  UNIT_LABELS,
  isOpening,
} from "./forms";
import UsersTab, { USER_FILTERS } from "./UsersTab";

type Kind = "items" | "materials" | "users";
type CatalogKind = Exclude<Kind, "users">;
type Dialog =
  | { type: "item"; value: CatalogItem | null }
  | { type: "material"; value: Material | null }
  | { type: "delete"; kind: CatalogKind; id: string; name: string };

const TABS: { value: Kind; label: string; icon: typeof Sofa }[] = [
  { value: "items", label: "Об'єкти", icon: Sofa },
  { value: "materials", label: "Матеріали", icon: Layers },
  { value: "users", label: "Користувачі", icon: Users },
];
const TITLES: Record<Kind, string> = {
  items: "Каталог об'єктів",
  materials: "Каталог матеріалів",
  users: "Користувачі",
};
const PATHS: Record<CatalogKind, string> = {
  items: "/admin/catalog-items",
  materials: "/admin/materials",
};

type Data = typeof catalog;

export default function AdminPage() {
  const user = useAuth((s) => s.user);
  const [kind, setKind] = useState<Kind>("items");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = async () => {
    const ok = await loadCatalog();
    setFailed(!ok);
    if (ok) setData({ ...catalog });
  };
  useEffect(() => {
    let active = true;
    void loadCatalog().then((ok) => {
      if (!active) return;
      setFailed(!ok);
      if (ok) setData({ ...catalog });
    });
    return () => {
      active = false;
    };
  }, []);

  const close = () => setDialog(null);
  const saved = () => {
    close();
    void load();
  };
  const changeKind = (next: Kind) => {
    setKind(next);
    setFilter("all");
    setQuery("");
  };

  const filters =
    kind === "items"
      ? CATEGORY_LABELS
      : kind === "materials"
        ? SURFACE_LABELS
        : USER_FILTERS;
  const q = query.trim().toLocaleLowerCase("uk");
  const matches = (name: string, group: string) =>
    name.toLocaleLowerCase("uk").includes(q) &&
    (filter === "all" || filter === group);

  return (
    <div className="h-full flex bg-surface text-ink font-sans">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-line p-4">
        <Link to="/dashboard" className="mb-1 px-2 pt-1 text-[17px] font-bold">
          <Logo size={28} />
        </Link>
        <p className="mb-6 px-2 text-[12px] text-ink-2">Адмін-панель</p>
        <nav aria-label="Розділи" className="space-y-1">
          {TABS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => changeKind(value)}
              className={`w-full h-11 px-3.5 flex items-center gap-3.5 rounded-control text-[14px] font-medium ${
                kind === value
                  ? "bg-accent-soft text-accent-strong"
                  : "text-ink-2 hover:bg-canvas"
              }`}
            >
              <Icon size={19} /> {label}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-3">
          {user && (
            <p className="px-3.5 text-[12px] text-ink-2 truncate">
              {user.name}, адміністратор
            </p>
          )}
          <BackLink />
        </div>
      </aside>

      <main className="flex-1 min-w-0 overflow-y-auto px-4 lg:px-8 py-5 lg:py-6">
        <div className="lg:hidden mb-4">
          <BackLink />
          <Segmented
            label="Розділ"
            value={kind}
            onChange={changeKind}
            options={TABS}
            className="mt-2"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[24px] lg:text-[28px] font-bold">
            {TITLES[kind]}
          </h1>
          <div className={`ml-auto ${kind === "users" ? "hidden" : ""}`}>
            <Button
              variant="primary"
              disabled={!data}
              className="h-10 px-5"
              onClick={() =>
                setDialog({
                  type: kind === "items" ? "item" : "material",
                  value: null,
                })
              }
            >
              <Plus size={17} />
              {kind === "items" ? "Додати об'єкт" : "Додати матеріал"}
            </Button>
          </div>
        </div>

        <div className="my-4 flex flex-wrap gap-3">
          <label className="h-10 px-3 w-full sm:w-72 flex items-center gap-2 rounded-control border border-line bg-canvas focus-within:border-accent">
            <Search size={17} className="text-ink-3" />
            <input
              type="search"
              aria-label={kind === "users" ? "Пошук за іменем або поштою" : "Пошук за назвою"}
              placeholder={kind === "users" ? "Ім'я або пошта…" : "Пошук за назвою…"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 min-w-0 bg-transparent text-[13px] outline-none"
            />
          </label>
          <select
            aria-label="Показати"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-10 px-3 rounded-control border border-line bg-surface text-[13px]"
          >
            <option value="all">Усі</option>
            {Object.entries(filters).map(([v, text]) => (
              <option key={v} value={v}>
                {text}
              </option>
            ))}
          </select>
        </div>

        {kind === "users" && <UsersTab query={query} filter={filter} />}
        {failed && kind !== "users" && (
          <div
            role="alert"
            className="mb-4 px-4 py-2.5 flex flex-wrap items-center gap-3 rounded-control border border-danger/40 bg-danger-soft text-[13px] text-danger"
          >
            Не вдалося завантажити каталог
            <Button onClick={() => void load()}>Спробувати ще раз</Button>
          </div>
        )}
        {!data && !failed && kind !== "users" && (
          <p role="status" className="py-10 text-center text-[14px] text-ink-2">
            Завантаження…
          </p>
        )}
        {data && kind === "items" && (
          <Items
            data={data}
            matches={matches}
            onEdit={(value) => setDialog({ type: "item", value })}
            onDelete={({ id, name }) =>
              setDialog({ type: "delete", kind: "items", id, name })
            }
          />
        )}
        {data && kind === "materials" && (
          <Table
            head={["Назва", "Поверхня", "Вистачає на", "Ціна"]}
            rows={data.materials
              .filter((m) => matches(m.name, m.surface_type))
              .map((m) => ({
                id: m.id,
                name: m.name,
                image: swatchUrl(m.pattern, m.colors[0]),
                cells: [
                  SURFACE_LABELS[m.surface_type],
                  `${num(m.coverage_per_unit)} м²`,
                  m.price_per_unit === null
                    ? "Не задано"
                    : `${uah(m.price_per_unit)} / ${UNIT_LABELS[m.unit]}`,
                ],
                onEdit: () => setDialog({ type: "material", value: m }),
                onDelete: () =>
                  setDialog({ type: "delete", kind: "materials", id: m.id, name: m.name }),
              }))}
          />
        )}
      </main>

      {dialog?.type === "item" && (
        <ItemDialog value={dialog.value} onClose={close} onSaved={saved} />
      )}
      {dialog?.type === "material" && (
        <MaterialDialog value={dialog.value} onClose={close} onSaved={saved} />
      )}
      {dialog?.type === "delete" && (
        <DeleteDialog
          name={dialog.name}
          path={`${PATHS[dialog.kind]}/${encodeURIComponent(dialog.id)}`}
          note={
            dialog.kind === "items"
              ? "У проєктах, де він уже стоїть, предмет залишиться."
              : "Якщо матеріал є хоча б в одному проєкті, видалити його не вийде."
          }
          onClose={close}
          onDone={saved}
        />
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/dashboard"
      className="h-10 px-3.5 inline-flex items-center gap-2.5 rounded-control text-[13px] text-ink-2 hover:bg-canvas"
    >
      <ArrowLeft size={17} /> До моїх проєктів
    </Link>
  );
}

function Items({
  data,
  matches,
  onEdit,
  onDelete,
}: {
  data: Data;
  matches: (name: string, group: string) => boolean;
  onEdit: (item: CatalogItem) => void;
  onDelete: (item: CatalogItem) => void;
}) {
  const thumbs = useThumbnails(data.objects);
  return (
    <Table
      head={["Назва", "Категорія", "Розміри"]}
      rows={[...data.objects, ...data.openings]
        .filter((i) => matches(i.name, i.category))
        .map((i) => ({
          id: i.id,
          name: i.name,
          image: thumbs[i.id],
          cells: [
            CATEGORY_LABELS[i.category],
            isOpening(i.category)
              ? `${num(i.width)} × ${num(i.height)} см`
              : `${num(i.width)} × ${num(i.depth)} × ${num(i.height)} см`,
          ],
          onEdit: () => onEdit(i),
          onDelete: () => onDelete(i),
        }))}
    />
  );
}

interface Row {
  id: string;
  name: string;
  image?: string;
  cells: ReactNode[];
  onEdit: () => void;
  onDelete: () => void;
}

function Table({ head, rows }: { head: string[]; rows: Row[] }) {
  if (!rows.length)
    return (
      <p className="py-10 text-center text-[14px] text-ink-2">
        Нічого не знайдено.
      </p>
    );
  return (
    <div className="overflow-x-auto rounded-panel border border-line">
      <table className="w-full min-w-[560px] text-left text-[13px]">
        <thead className="bg-canvas text-[12px] text-ink-2">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-2.5 font-medium">
                {h}
              </th>
            ))}
            <th className="px-4 py-2.5 text-right font-medium">Дії</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-line hover:bg-canvas/60">
              <td className="px-4 py-2">
                <span className="flex items-center gap-3 font-medium">
                  <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-canvas">
                    {r.image && (
                      <img
                        src={r.image}
                        alt=""
                        className="size-full object-contain"
                      />
                    )}
                  </span>
                  {r.name}
                </span>
              </td>
              {r.cells.map((c, i) => (
                <td key={i} className="px-4 py-2 text-ink-2 tabular-nums">
                  {c}
                </td>
              ))}
              <td className="px-4 py-2">
                <div className="flex justify-end gap-1">
                  <IconButton label={`Змінити: ${r.name}`} onClick={r.onEdit}>
                    <Pencil size={16} />
                  </IconButton>
                  <IconButton
                    label={`Видалити: ${r.name}`}
                    onClick={r.onDelete}
                  >
                    <Trash2 size={16} />
                  </IconButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DeleteDialog({
  name,
  path,
  note,
  onClose,
  onDone,
}: {
  name: string;
  path: string;
  note: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(path, "DELETE");
      onDone();
    } catch (e) {
      noteAuthError(e);
      setError(e instanceof ApiError ? e.message : "Сталася помилка");
      setBusy(false);
    }
  };
  return (
    <Modal title="Видалити з каталогу?" onClose={onClose}>
      <p className="text-[14px] break-words">
        «{name}» буде видалено назавжди. {note}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Скасувати</Button>
        <Button variant="danger" disabled={busy} onClick={() => void run()}>
          Видалити
        </Button>
      </div>
    </Modal>
  );
}
