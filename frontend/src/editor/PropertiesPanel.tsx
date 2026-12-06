import {
  Box,
  DoorOpen,
  FlipHorizontal2,
  Grid2x2,
  SquareDashedBottom,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import { useRoomStore } from "../store/roomStore";
import { Button, IconButton, Panel } from "../ui";
import { NumberField } from "../ui/NumberField";
import { edgeAt, isDoubleDoor } from "./geometry";
import type { Opening, SceneObject } from "./geometry";
import { num } from "./format";
import { boundsOf, edgesOf, round1 } from "./polygon";
import RoomPanel from "./RoomPanel";
import { isWallItem } from "../store/catalog";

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
  const rooms = useRoomStore((s) => s.rooms);
  const b = boundsOf(rooms.flatMap((r) => r.points));
  const update = useRoomStore((s) => s.updateObject);
  const wall = isWallItem(o.itemId);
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
        <NumberField label="X" unit="см" value={o.x} min={b.minX} max={b.maxX} onCommit={(x) => update(o.id, { x })} />
        <NumberField label="Y" unit="см" value={o.y} min={b.minY} max={b.maxY} onCommit={(y) => update(o.id, { y })} />
        {wall ? (
          <NumberField label="Від підлоги" unit="см" value={o.elevation ?? 0} min={0} max={2000} onCommit={(elevation) => update(o.id, { elevation })} />
        ) : (
          <NumberField label="Поворот" unit="°" value={o.rotation} min={-360} max={360} onCommit={(rotation) => update(o.id, { rotation })} />
        )}
      </div>
      {wall && (
        <p className="mt-1 text-[12px] text-ink-2">
          Висить на стіні: перетягніть, щоб перевісити на іншу. «Від підлоги» — висота нижнього краю.
        </p>
      )}
      <div className="mt-4 flex gap-2">
        {!wall && (
          <Button className="flex-1" onClick={() => update(o.id, { rotation: o.rotation + 90 })}>
            <RotateCw size={16} /> На 90°
          </Button>
        )}
        <DeleteButton />
      </div>
    </Panel>
  );
}

function OpeningProperties({ o }: { o: Opening }) {
  const rooms = useRoomStore((s) => s.rooms);
  const update = useRoomStore((s) => s.updateOpening);
  return (
    <Panel
      title={o.name}
      icon={
        o.kind === "door" ? (
          <DoorOpen size={18} />
        ) : o.kind === "opening" ? (
          <SquareDashedBottom size={18} />
        ) : (
          <Grid2x2 size={18} />
        )
      }
      action={<Deselect />}
    >
      <h3 className="mb-2 text-[13px] font-semibold">Розмір</h3>
      <div className="grid grid-cols-3 gap-2">
        <NumberField label="Ширина" unit="см" value={o.width} min={30} max={1000} onCommit={(width) => update(o.id, { width })} />
        <NumberField label="Висота" unit="см" value={o.height} min={30} max={1000} onCommit={(height) => update(o.id, { height })} />
        {o.kind !== "door" && (
          <NumberField label="Від підлоги" unit="см" value={o.sill} min={0} max={1000} onCommit={(sill) => update(o.id, { sill })} />
        )}
      </div>
      <h3 className="mt-4 mb-2 text-[13px] font-semibold">Положення</h3>
      <div className="grid grid-cols-[3fr_2fr] gap-2">
        <label className="min-w-0 text-[12px] text-ink-2">
          <span className="block mb-1">Стіна</span>
          <select
            value={`${o.roomId}:${o.edge}`}
            onChange={(e) => {
              const [roomId, edge] = e.target.value.split(":");
              update(o.id, { roomId, edge: Number(edge) });
            }}
            className="h-9 w-full px-2 rounded-control border border-line bg-surface text-[13px] text-ink"
          >
            {rooms.map((r) =>
              edgesOf(r.points).map((e, i) => (
                <option key={`${r.id}:${i}`} value={`${r.id}:${i}`}>
                  {rooms.length > 1 && `${r.name}: `}стіна {i + 1} (
                  {num(Math.round(e.length) / 100)} м)
                </option>
              )),
            )}
          </select>
        </label>
        <NumberField label="Від кута" unit="см" value={o.offset} min={0} max={round1(edgeAt(o, rooms).length)} onCommit={(offset) => update(o.id, { offset })} />
      </div>
      <p className="mt-1 text-[12px] text-ink-2">
        «Від кута» — відстань до центра елемента від початку стіни. Номери стін
        видно на 2D-плані.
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
  onAddRoom,
}: {
  onAddRoom: () => void;
}) {
  const object = useRoomStore((s) =>
    s.objects.find((o) => o.id === s.selectedId),
  );
  const opening = useRoomStore((s) =>
    s.openings.find((o) => o.id === s.selectedId),
  );

  if (object) return <ObjectProperties key={object.id} o={object} />;
  if (opening) return <OpeningProperties key={opening.id} o={opening} />;

  return <RoomPanel onAddRoom={onAddRoom} />;
}
