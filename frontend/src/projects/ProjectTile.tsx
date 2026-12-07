import { Link } from "react-router-dom";
import {
  CalendarDays,
  Coins,
  Columns2,
  Copy,
  EllipsisVertical,
  FolderOpen,
  GitBranch,
  Pencil,
  ReceiptText,
  Share2,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { uah } from "../editor/format";
import { Menu } from "../ui/Menu";
import RoomImage from "./RoomImage";
import type { ProjectCard } from "./projectList";

const date = new Intl.DateTimeFormat("uk-UA", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

interface Props {
  card: ProjectCard;
  list: boolean;
  onOpen: () => void;
  onEstimate: () => void;
  onShare: () => void;
  onDuplicate: () => void;
  onVariant: () => void;
  onCompare: () => void;
  onRename: () => void;
  onDelete: () => void;
}

export default function ProjectTile({
  card,
  list,
  onOpen,
  onEstimate,
  onShare,
  onDuplicate,
  onVariant,
  onCompare,
  onRename,
  onDelete,
}: Props) {
  const damaged = !card.scene;
  // На телефоні картка завжди рядком, як у макеті.
  return (
    <li
      className={`relative flex rounded-panel border border-line bg-surface transition-shadow hover:shadow-md ${
        list ? "" : "sm:flex-col"
      }`}
    >
      <RoomImage
        cacheKey={`${card.id}:${card.version}`}
        scene={card.scene}
        className={`shrink-0 m-1.5 rounded-control ${
          list
            ? "w-28 sm:w-36 h-24"
            : "w-28 h-24 sm:w-auto sm:h-auto sm:aspect-[3/2]"
        }`}
      />
      <div className={`flex-1 min-w-0 py-3 pl-2 pr-12 ${list ? "" : "sm:px-4 sm:pr-12"}`}>
        <h3 className="mb-1.5 text-[15px] font-semibold truncate">
          {/* Посилання розтягнуто на всю картку. */}
          <Link
            to={`/projects/${card.id}`}
            className="after:absolute after:inset-0 after:rounded-panel"
          >
            {card.name}
          </Link>
        </h3>
        <p className="flex items-center gap-2 text-[12px] text-ink-2">
          <CalendarDays size={15} className="shrink-0" />
          <span>Змінено {date.format(card.updatedAt)}</span>
        </p>
        <p
          className={`mt-1.5 flex items-center gap-2 text-[12px] tabular-nums ${damaged ? "text-danger" : "text-ink-2"}`}
        >
          {damaged ? (
            <TriangleAlert size={15} className="shrink-0" />
          ) : (
            <Coins size={15} className="shrink-0" />
          )}
          {damaged
            ? "Дані пошкоджено"
            : card.cost === null
              ? "Вартість не визначено"
              : uah(card.cost)}
        </p>
      </div>
      <Menu
        label={`Дії з проєктом «${card.name}»`}
        className="absolute z-10 has-aria-expanded:z-20 right-2 bottom-2"
        triggerClass="size-9 grid place-items-center rounded-full text-ink-2 hover:bg-accent-soft hover:text-accent-strong"
        trigger={<EllipsisVertical size={18} />}
        items={[
          { label: "Відкрити", icon: <FolderOpen size={16} />, onSelect: onOpen },
          { label: "Кошторис", icon: <ReceiptText size={16} />, disabled: damaged, onSelect: onEstimate },
          { label: "Поділитися", icon: <Share2 size={16} />, disabled: damaged, onSelect: onShare },
          { label: "Дублювати", icon: <Copy size={16} />, disabled: damaged, onSelect: onDuplicate },
          { label: "Створити варіант", icon: <GitBranch size={16} />, disabled: damaged, onSelect: onVariant },
          { label: "Порівняти", icon: <Columns2 size={16} />, disabled: damaged, onSelect: onCompare },
          { label: "Перейменувати", icon: <Pencil size={16} />, onSelect: onRename },
          { label: "Видалити", icon: <Trash2 size={16} />, danger: true, onSelect: onDelete },
        ]}
      />
    </li>
  );
}
