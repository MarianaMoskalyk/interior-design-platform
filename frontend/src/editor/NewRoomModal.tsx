import { useId, useState } from "react";
import { useRoomStore } from "../store/roomStore";
import { Button, Field, Modal, Segmented } from "../ui";
import { num, num2 } from "./format";
import { rectangle, roomArea } from "./geometry";
import { ROOM_MAX, ROOM_MIN, parseRoomSize } from "./roomValidation";

type Shape = "rect" | "corner";
type Key = "length" | "width" | "height";

const FIELDS: { key: Key; label: string }[] = [
  { key: "length", label: "Довжина" },
  { key: "width", label: "Ширина" },
  { key: "height", label: "Висота" },
];

/** Кутова кімната: прямокутник без четвертини. */
function cornerShape(w: number, h: number) {
  const x = Math.round(w / 2);
  const y = Math.round(h / 2);
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y },
    { x, y },
    { x, y: h },
    { x: 0, y: h },
  ];
}

const freeName = (names: string[]) => {
  let n = names.length + 1;
  while (names.includes(`Кімната ${n}`)) n++;
  return `Кімната ${n}`;
};

export default function NewRoomModal({ onClose }: { onClose: () => void }) {
  const addRoom = useRoomStore((s) => s.addRoom);
  const id = useId();
  const [shape, setShape] = useState<Shape>("rect");
  const [name, setName] = useState(() =>
    freeName(useRoomStore.getState().rooms.map((r) => r.name)),
  );
  const [text, setText] = useState({ length: "4", width: "3", height: "2,7" });
  const [error, setError] = useState<string | null>(null);

  const length = parseRoomSize(text.length);
  const width = parseRoomSize(text.width);
  const height = parseRoomSize(text.height);
  const parsed = { length, width, height };
  const points =
    length.value === null || width.value === null
      ? null
      : shape === "rect"
        ? rectangle(0, 0, length.value * 100, width.value * 100)
        : cornerShape(length.value * 100, width.value * 100);
  const ready = points && height.value !== null && name.trim();

  return (
    <Modal title="Нова кімната" onClose={onClose}>
      <form
        className="space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready || height.value === null) return;
          if (addRoom({ name: name.trim(), points, height: height.value }))
            onClose();
          else setError(useRoomStore.getState().notice);
        }}
      >
        <div>
          <label htmlFor={id} className="block mb-1 text-[12px] text-ink-2">
            Назва
          </label>
          <input
            id={id}
            autoFocus
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-9 px-2.5 rounded-control border border-line text-[13px] outline-none focus:border-accent"
          />
        </div>
        <Segmented
          label="Форма"
          value={shape}
          onChange={setShape}
          options={[
            { value: "rect", label: "Прямокутна" },
            { value: "corner", label: "Кутова (Г)" },
          ]}
        />
        <div className="grid grid-cols-3 gap-3">
          {FIELDS.map(({ key, label }) => (
            <Field
              key={key}
              label={label}
              unit="м"
              value={text[key]}
              error={parsed[key].error}
              onChange={(v) => {
                setError(null);
                setText((t) => ({ ...t, [key]: v }));
              }}
            />
          ))}
        </div>
        <p className="text-[12px] text-ink-2">
          Розміри — від {ROOM_MIN} до {num(ROOM_MAX)} м.{" "}
          {points && <>Площа: {num2(roomArea({ points }))} м². </>}
          Форму потім можна змінити на 2D-плані.
        </p>
        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
        <div className="pt-1.5 flex justify-end gap-2">
          <Button onClick={onClose}>Скасувати</Button>
          <Button type="submit" variant="primary" disabled={!ready}>
            Додати
          </Button>
        </div>
      </form>
    </Modal>
  );
}
