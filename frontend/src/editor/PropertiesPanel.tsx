import {
  Box,
  DoorOpen,
  FlipHorizontal2,
  Grid2x2,
  RotateCw,
  Ruler,
  Trash2,
  X,
} from "lucide-react";
import { useRoomStore } from "../store/roomStore";
import { Button, Field, IconButton, Panel } from "../ui";
import { NumberField } from "../ui/NumberField";
import { WALLS, isDoubleDoor, wallLength } from "./geometry";
import type { Opening, SceneObject, Wall } from "./geometry";
import { num } from "./format";

function Deselect() {
  const select = useRoomStore((s) => s.select);
  return (
    <IconButton label="Зняти вибір" onClick={() => select(null)}>
      <X size={17} />
    </IconButton>
  );
}

function DeleteButton() {
  const removeSelected = useRoomStore((s) => s.removeSelected);
  return (
    <Button className="flex-1 text-danger" onClick={removeSelected}>
      <Trash2 size={16} /> Видалити
    </Button>
  );
}

function ObjectProperties({ o }: { o: SceneObject }) {
  const room = useRoomStore((s) => s.dimensions);
  const update = useRoomStore((s) => s.updateObject);
  const size = (key: "width" | "depth" | "height", label: string) => (
    <NumberField
      label={label}
      unit="см"
      value={o[key]}
      min={1}
      max={1000}
      onCommit={(v) => update(o.id, { [key]: v })}
    />
  );
  return (
    <Panel title={o.name} icon={<Box size={18} />} action={<Deselect />}>
      <h3 className="mb-2 text-[13px] font-semibold">Розмір</h3>
      <div className="grid grid-cols-3 gap-2">
        {size("width", "Ширина")}
        {size("depth", "Глибина")}
        {size("height", "Висота")}
      </div>
      <h3 className="mt-4 mb-2 text-[13px] font-semibold">Положення центра</h3>
      <div className="grid grid-cols-3 gap-2">
        <NumberField label="X" unit="см" value={o.x} min={0} max={room.length * 100} onCommit={(x) => update(o.id, { x })} />
        <NumberField label="Y" unit="см" value={o.y} min={0} max={room.width * 100} onCommit={(y) => update(o.id, { y })} />
        <NumberField label="Поворот" unit="°" value={o.rotation} min={-360} max={360} onCommit={(rotation) => update(o.id, { rotation })} />
      </div>
      <div className="mt-4 flex gap-2">
        <Button className="flex-1" onClick={() => update(o.id, { rotation: o.rotation + 90 })}>
          <RotateCw size={16} /> На 90°
        </Button>
        <DeleteButton />
      </div>
    </Panel>
  );
}

const WALL_LABELS: Record<Wall, string> = {
  north: "Верхня на плані",
  east: "Права на плані",
  south: "Нижня на плані",
  west: "Ліва на плані",
};

function OpeningProperties({ o }: { o: Opening }) {
  const room = useRoomStore((s) => s.dimensions);
  const update = useRoomStore((s) => s.updateOpening);
  return (
    <Panel
      title={o.name}
      icon={o.kind === "door" ? <DoorOpen size={18} /> : <Grid2x2 size={18} />}
      action={<Deselect />}
    >
      <h3 className="mb-2 text-[13px] font-semibold">Розмір</h3>
      <div className="grid grid-cols-3 gap-2">
        <NumberField label="Ширина" unit="см" value={o.width} min={30} max={1000} onCommit={(width) => update(o.id, { width })} />
        <NumberField label="Висота" unit="см" value={o.height} min={30} max={1000} onCommit={(height) => update(o.id, { height })} />
        {o.kind === "window" && (
          <NumberField label="Від підлоги" unit="см" value={o.sill} min={0} max={1000} onCommit={(sill) => update(o.id, { sill })} />
        )}
      </div>
      <h3 className="mt-4 mb-2 text-[13px] font-semibold">Положення</h3>
      <div className="grid grid-cols-[3fr_2fr] gap-2">
        <label className="min-w-0 text-[12px] text-ink-2">
          <span className="block mb-1">Стіна</span>
          <select
            value={o.wall}
            onChange={(e) => update(o.id, { wall: e.target.value as Wall })}
            className="h-9 w-full px-2 rounded-control border border-line bg-surface text-[13px] text-ink"
          >
            {WALLS.map((w) => (
              <option key={w} value={w}>
                {WALL_LABELS[w]}
              </option>
            ))}
          </select>
        </label>
        <NumberField label="Від кута" unit="см" value={o.offset} min={0} max={wallLength(o.wall, room)} onCommit={(offset) => update(o.id, { offset })} />
      </div>
      <p className="mt-1 text-[12px] text-ink-2">
        «Від кута» — відстань до центра елемента.
      </p>
      <div className="mt-4 flex gap-2">
        {o.kind === "door" && !isDoubleDoor(o.width) && (
          <Button className="flex-1" onClick={() => update(o.id, { flip: !o.flip })}>
            <FlipHorizontal2 size={16} /> Петлі
          </Button>
        )}
        <DeleteButton />
      </div>
    </Panel>
  );
}

export default function PropertiesPanel({
  onEditRoom,
}: {
  onEditRoom: () => void;
}) {
  const room = useRoomStore((s) => s.dimensions);
  const object = useRoomStore((s) =>
    s.objects.find((o) => o.id === s.selectedId),
  );
  const opening = useRoomStore((s) =>
    s.openings.find((o) => o.id === s.selectedId),
  );

  if (object) return <ObjectProperties key={object.id} o={object} />;
  if (opening) return <OpeningProperties key={opening.id} o={opening} />;

  return (
    <Panel title="Кімната" icon={<Ruler size={18} />}>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Довжина" unit="м" value={num(room.length)} disabled />
        <Field label="Ширина" unit="м" value={num(room.width)} disabled />
        <Field label="Висота" unit="м" value={num(room.height)} disabled />
      </div>
      <Button className="w-full mt-3" onClick={onEditRoom}>
        Змінити розміри
      </Button>
    </Panel>
  );
}
