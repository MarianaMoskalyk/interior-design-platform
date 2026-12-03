import { useState } from "react";
import { useRoomStore } from "../store/roomStore";
import type { RoomDimensions } from "../store/roomStore";
import { Button, Field, Modal } from "../ui";
import { num, num2 } from "./format";
import { ROOM_MAX, ROOM_MIN, parseRoomSize } from "./roomValidation";

const FIELDS: { key: keyof RoomDimensions; label: string }[] = [
  { key: "length", label: "Довжина" },
  { key: "width", label: "Ширина" },
  { key: "height", label: "Висота" },
];

const toText = (n: number) => String(n).replace(".", ",");

export default function RoomSettingsModal({ onClose }: { onClose: () => void }) {
  const dimensions = useRoomStore((s) => s.dimensions);
  const setDimensions = useRoomStore((s) => s.setDimensions);
  const [text, setText] = useState({
    length: toText(dimensions.length),
    width: toText(dimensions.width),
    height: toText(dimensions.height),
  });

  const [error, setError] = useState<string | null>(null);

  const length = parseRoomSize(text.length);
  const width = parseRoomSize(text.width);
  const height = parseRoomSize(text.height);
  const parsed = { length, width, height };
  const valid =
    length.value !== null && width.value !== null && height.value !== null;

  return (
    <Modal title="Розміри кімнати" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (length.value === null || width.value === null || height.value === null)
            return;
          const problem = setDimensions({
            length: length.value,
            width: width.value,
            height: height.value,
          });
          if (problem) setError(problem);
          else onClose();
        }}
      >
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
        <p className="mt-3 text-[12px] text-ink-2">
          Допустимі значення: {ROOM_MIN}–{num(ROOM_MAX)} м.{" "}
          {length.value !== null && width.value !== null && (
            <>Площа підлоги: {num2(length.value * width.value)} м²</>
          )}
        </p>
        {error && (
          <p role="alert" className="mt-3 text-[13px] text-danger">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={onClose}>Скасувати</Button>
          <Button type="submit" variant="primary" disabled={!valid}>
            Застосувати
          </Button>
        </div>
      </form>
    </Modal>
  );
}
