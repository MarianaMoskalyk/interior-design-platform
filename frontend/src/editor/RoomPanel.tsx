import { useState } from "react";
import { DraftingCompass, Plus, Ruler, Trash2, X } from "lucide-react";
import { activeRoom, useRoomStore } from "../store/roomStore";
import type { Room } from "../store/roomStore";
import { Button, IconButton, Panel } from "../ui";
import { NumberField } from "../ui/NumberField";
import { roomArea } from "./geometry";
import { LIMITS, edgesOf, round1 } from "./polygon";
import { num, num2 } from "./format";
import {
  moveCorner,
  removeCorner,
  setRoomHeight,
  setWallLength,
  splitWall,
} from "./roomEdit";
import { ROOM_MAX, ROOM_MIN } from "./roomValidation";

const NAME_MAX = 50;

/** Вибір кімнати для панелі; з однією кімнатою не потрібен. */
export function RoomSelect() {
  const rooms = useRoomStore((s) => s.rooms);
  const room = useRoomStore(activeRoom);
  const setActiveRoom = useRoomStore((s) => s.setActiveRoom);
  if (rooms.length < 2) return null;
  return (
    <label className="block mb-3 text-[12px] text-ink-2">
      Кімната
      <select
        value={room.id}
        onChange={(e) => setActiveRoom(e.target.value)}
        className="mt-1 h-9 w-full px-2 rounded-control border border-line bg-surface text-[13px] text-ink"
      >
        {rooms.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function NameField({ room }: { room: Room }) {
  const rename = useRoomStore((s) => s.renameRoom);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const name = draft?.trim();
    if (name && name !== room.name) rename(room.id, name);
    setDraft(null);
  };
  return (
    <label className="block mb-3 text-[12px] text-ink-2">
      Назва
      <input
        value={draft ?? room.name}
        maxLength={NAME_MAX}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setDraft(null);
        }}
        className="mt-1 w-full h-9 px-2.5 rounded-control border border-line text-[13px] text-ink outline-none focus:border-accent"
      />
    </label>
  );
}

function LengthField({
  room,
  index,
  label,
}: {
  room: Room;
  index: number;
  label: string;
}) {
  const editRooms = useRoomStore((s) => s.editRooms);
  const length = edgesOf(room.points)[index].length;
  return (
    <NumberField
      label={label}
      unit="м"
      value={Math.round(length) / 100}
      min={LIMITS.wallMin / 100}
      max={LIMITS.wallMax / 100}
      onCommit={(v) =>
        editRooms((l) => setWallLength(l, room.id, index, v * 100))
      }
    />
  );
}

function ClosePart() {
  const selectPart = useRoomStore((s) => s.selectPart);
  return (
    <IconButton label="Зняти вибір" onClick={() => selectPart(null)}>
      <X size={17} />
    </IconButton>
  );
}

function WallPanel({ room, index }: { room: Room; index: number }) {
  const editRooms = useRoomStore((s) => s.editRooms);
  const selectPart = useRoomStore((s) => s.selectPart);
  return (
    <Panel
      title={`${room.name}: стіна ${index + 1}`}
      icon={<Ruler size={18} />}
      action={<ClosePart />}
    >
      <LengthField room={room} index={index} label="Довжина" />
      <Button
        className="w-full mt-3"
        onClick={() => {
          if (editRooms((l) => splitWall(l, room.id, index)))
            selectPart({ kind: "corner", roomId: room.id, index: index + 1 });
        }}
      >
        <Plus size={16} /> Додати кут посередині
      </Button>
      <p className="mt-2 text-[12px] text-ink-2">
        На 2D-плані стіну можна тягнути мишею. Кут ділить стіну на дві:
        потягніть одну з них, щоб зробити виступ.
      </p>
    </Panel>
  );
}

function CornerPanel({ room, index }: { room: Room; index: number }) {
  const editRooms = useRoomStore((s) => s.editRooms);
  const selectPart = useRoomStore((s) => s.selectPart);
  const p = room.points[index];
  const field = (axis: "x" | "y", label: string) => (
    <NumberField
      label={label}
      unit="см"
      value={round1(p[axis])}
      min={-LIMITS.planMax}
      max={LIMITS.planMax * 2}
      onCommit={(v) =>
        editRooms((l) => moveCorner(l, room.id, index, { ...p, [axis]: v }))
      }
    />
  );
  return (
    <Panel
      title={`${room.name}: кут ${index + 1}`}
      icon={<DraftingCompass size={18} />}
      action={<ClosePart />}
    >
      <div className="grid grid-cols-2 gap-2">
        {field("x", "X на плані")}
        {field("y", "Y на плані")}
      </div>
      <Button
        className="w-full mt-3 text-danger"
        disabled={room.points.length <= 3}
        onClick={() => {
          if (editRooms((l) => removeCorner(l, room.id, index)))
            selectPart(null);
        }}
      >
        <Trash2 size={16} /> Прибрати кут
      </Button>
    </Panel>
  );
}

/** Активна кімната, її стіна або кут. */
export default function RoomPanel({ onAddRoom }: { onAddRoom: () => void }) {
  const room = useRoomStore(activeRoom);
  const many = useRoomStore((s) => s.rooms.length > 1);
  const part = useRoomStore((s) => s.part);
  const editRooms = useRoomStore((s) => s.editRooms);
  const removeRoom = useRoomStore((s) => s.removeRoom);

  if (part?.roomId === room.id && part.index < room.points.length) {
    const key = `${room.id}:${part.kind}:${part.index}`;
    return part.kind === "wall" ? (
      <WallPanel key={key} room={room} index={part.index} />
    ) : (
      <CornerPanel key={key} room={room} index={part.index} />
    );
  }
  return (
    <Panel title="Кімната" icon={<Ruler size={18} />}>
      <RoomSelect />
      <div key={room.id}>
        <NameField room={room} />
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Висота"
            unit="м"
            value={room.height}
            min={ROOM_MIN}
            max={ROOM_MAX}
            onCommit={(v) =>
              editRooms((l) =>
                setRoomHeight(l, room.id, Math.round(v * 100) / 100),
              )
            }
          />
          <div className="text-[12px] text-ink-2">
            Площа
            <p className="mt-1 h-9 flex items-center text-[14px] font-semibold text-ink tabular-nums">
              {num2(roomArea(room))} м²
            </p>
          </div>
        </div>
        <h3 className="mt-4 mb-2 text-[13px] font-semibold">Довжина стін</h3>
        <div className="grid grid-cols-2 gap-2">
          {room.points.map((_, i) => (
            <LengthField
              key={i}
              room={room}
              index={i}
              label={`Стіна ${num(i + 1)}`}
            />
          ))}
        </div>
      </div>
      <p className="mt-2 text-[12px] text-ink-2">
        На 2D-плані тягніть мишею стіни, кути й підпис кімнати. Подвійний клік
        по стіні додає кут.
      </p>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" onClick={onAddRoom}>
          <Plus size={16} /> Ще кімната
        </Button>
        {many && (
          <Button
            className="flex-1 text-danger"
            onClick={() => removeRoom(room.id)}
          >
            <Trash2 size={16} /> Видалити
          </Button>
        )}
      </div>
    </Panel>
  );
}
