import { useState } from "react";
import { Check, ChevronDown, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { MAX_FLOORS } from "../store/floors";
import { useRoomStore } from "../store/roomStore";
import { Button, Modal } from "../ui";
import { Menu } from "../ui/Menu";

/** Поверхи будинку: перемикання, новий поверх, назва й видалення. */
export default function FloorSwitcher() {
  const floors = useRoomStore((s) => s.floors);
  const activeId = useRoomStore((s) => s.activeFloorId);
  const setActive = useRoomStore((s) => s.setActiveFloor);
  const addFloor = useRoomStore((s) => s.addFloor);
  const [dialog, setDialog] = useState<"rename" | "remove" | null>(null);
  const active = floors.find((f) => f.id === activeId) ?? floors[0];
  const full = floors.length >= MAX_FLOORS;

  return (
    <>
      <Menu
        label="Поверхи"
        trigger={
          <>
            <Layers size={16} className="text-ink-2" />
            <span className="max-w-28 truncate">{active.name}</span>
            <ChevronDown size={14} className="text-ink-3" />
          </>
        }
        triggerClass="h-9 px-3 flex items-center gap-2 rounded-control border border-line bg-surface text-[13px] font-medium hover:bg-canvas"
        header={
          <p className="px-2.5 pt-1 pb-2 mb-1 border-b border-line text-[12px] text-ink-2">
            До {MAX_FLOORS} поверхів
          </p>
        }
        // Поверхи показуємо згори вниз, як у будинку.
        items={[
          ...[...floors].reverse().map((f) => ({
            label: f.name,
            icon:
              f.id === activeId ? (
                <Check size={16} className="text-accent" />
              ) : (
                <span className="w-4" />
              ),
            onSelect: () => setActive(f.id),
          })),
          {
            label: "Новий поверх",
            icon: <Plus size={16} />,
            disabled: full,
            onSelect: addFloor,
          },
          {
            label: "Перейменувати",
            icon: <Pencil size={16} />,
            onSelect: () => setDialog("rename"),
          },
          {
            label: "Видалити поверх",
            icon: <Trash2 size={16} />,
            danger: true,
            disabled: floors.length === 1,
            onSelect: () => setDialog("remove"),
          },
        ]}
      />
      {dialog === "rename" && (
        <RenameDialog
          id={active.id}
          name={active.name}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "remove" && (
        <RemoveDialog
          id={active.id}
          name={active.name}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function RenameDialog({
  id,
  name,
  onClose,
}: {
  id: string;
  name: string;
  onClose: () => void;
}) {
  const rename = useRoomStore((s) => s.renameFloor);
  const taken = useRoomStore((s) =>
    s.floors.filter((f) => f.id !== id).map((f) => f.name),
  );
  const [draft, setDraft] = useState(name);
  const value = draft.trim();
  const error = !value
    ? "Введіть назву"
    : taken.includes(value)
      ? "Поверх із такою назвою вже є"
      : null;
  const save = () => {
    if (error) return;
    rename(id, value);
    onClose();
  };
  return (
    <Modal title="Назва поверху" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          autoFocus
          aria-label="Назва поверху"
          maxLength={30}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.select()}
          aria-invalid={!!error}
          className="w-full h-10 px-3 rounded-control border border-line text-[14px] outline-none focus:border-accent"
        />
        {error && draft !== name && (
          <p className="mt-1.5 text-[12px] text-danger">{error}</p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={onClose}>Скасувати</Button>
          <Button variant="primary" type="submit" disabled={!!error}>
            Зберегти
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function RemoveDialog({
  id,
  name,
  onClose,
}: {
  id: string;
  name: string;
  onClose: () => void;
}) {
  const remove = useRoomStore((s) => s.removeFloor);
  return (
    <Modal title="Видалити поверх?" onClose={onClose}>
      <p className="text-[14px] break-words">
        «{name}» зникне разом із кімнатами, меблями, дверима й вікнами.
        Повернути його можна через Ctrl+Z.
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Залишити</Button>
        <Button
          variant="danger"
          onClick={() => {
            remove(id);
            onClose();
          }}
        >
          Видалити
        </Button>
      </div>
    </Modal>
  );
}
