import { useState } from "react";
import { Field } from "./index";

const show = (n: number) => String(n).replace(".", ",");

/**
 * Поле з числом: записує значення після Enter або виходу з поля,
 * Esc повертає старе. Порожнє поле дозволене лише з onClear.
 */
export function NumberField({
  label,
  unit,
  value,
  min,
  max,
  onCommit,
  onClear,
}: {
  label: string;
  unit: string;
  value: number | null;
  min: number;
  max: number;
  onCommit: (value: number) => void;
  onClear?: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft?.trim().replace(/−/g, "-").replace(",", ".") ?? "";
  const parsed = /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
  const empty = draft !== null && text === "";
  const error =
    draft === null || (empty && onClear)
      ? null
      : Number.isNaN(parsed)
        ? "Потрібне число"
        : parsed < min || parsed > max
          ? `${show(min)}–${show(max)}`
          : null;
  const commit = () => {
    if (draft !== null && !error) {
      if (empty) onClear?.();
      else if (parsed !== value) onCommit(parsed);
    }
    setDraft(null);
  };
  return (
    <div
      onBlur={commit}
      onKeyDown={(e) => {
        // Вихід із поля записує значення й повертає гарячі клавіші.
        if (e.key === "Enter") (e.target as HTMLElement).blur();
        if (e.key === "Escape") setDraft(null);
      }}
    >
      <Field
        label={label}
        unit={unit}
        value={draft ?? (value === null ? "" : show(value))}
        error={error}
        onChange={setDraft}
      />
    </div>
  );
}
