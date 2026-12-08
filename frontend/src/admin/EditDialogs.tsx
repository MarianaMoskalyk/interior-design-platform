import { useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Box, ImagePlus, Plus, Upload, X } from "lucide-react";
import { ApiError, api } from "../api/client";
import { OBJECTS } from "../editor/catalogData";
import type { CatalogItem, Material } from "../editor/catalogData";
import { noteAuthError } from "../store/auth";
import { PATTERNS } from "../store/catalog";
import { swatchUrl } from "../store/textures";
import { Button, Field, IconButton, Modal } from "../ui";
import {
  CATEGORY_LABELS,
  COLORS_MAX,
  PATTERN_LABELS,
  SURFACE_LABELS,
  UNIT_LABELS,
  isOpening,
  itemToForm,
  materialToForm,
  newItem,
  newMaterial,
  parseItemForm,
  parseMaterialForm,
} from "./forms";
import type { Errors, ItemForm, Parsed } from "./forms";
import { MODEL_MAX_MB, isGlb, shrinkPhoto, toBase64 } from "./files";
import { measureModel } from "../editor/uploadedModels";

const show = (n: number) => String(n).replace(".", ",");

/** Фото для картки каталогу: зменшуємо в браузері й зберігаємо разом із предметом. */
function PhotoField({
  value,
  onChange,
}: {
  value: string;
  onChange: (photo: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      onChange(await shrinkPhoto(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося додати фото");
    }
  };
  return (
    <div>
      <p className="mb-1 text-[12px] text-ink-2">Фото</p>
      <div className="flex items-center gap-3">
        <span className="size-16 shrink-0 grid place-items-center overflow-hidden rounded-control border border-line bg-canvas text-ink-3">
          {value ? (
            <img src={value} alt="Фото предмета" className="size-full object-contain" />
          ) : (
            <ImagePlus size={22} />
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => input.current?.click()}>
            {value ? "Замінити" : "Додати фото"}
          </Button>
          {value && <Button onClick={() => onChange("")}>Прибрати</Button>}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Файл фото"
          className="hidden"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error ? (
        <p role="alert" className="mt-1 text-[12px] text-danger">{error}</p>
      ) : (
        <p className="mt-1 text-[12px] text-ink-3">
          Без фото картинку для каталогу намалює 3D-модель.
        </p>
      )}
    </div>
  );
}

/** Власна 3D-модель .glb: вантажимо на сервер і беремо з неї розміри. */
function ModelUpload({
  form,
  set,
}: {
  form: ItemForm;
  set: (patch: Partial<ItemForm>) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNote(null);
    if (file.size > MODEL_MAX_MB * 1024 * 1024) {
      setError(`Модель завелика: до ${MODEL_MAX_MB} МБ`);
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isGlb(bytes)) {
      setError("Потрібен файл .glb (glTF 2.0). Збережіть модель у цьому форматі");
      return;
    }
    setBusy(true);
    try {
      const size = await measureModel(bytes.slice().buffer);
      const { model_url } = await api<{ model_url: string }>(
        "/admin/models",
        "POST",
        { data: toBase64(bytes) },
        60_000,
      );
      const fits = (v: number) => v >= 1 && v <= 1000;
      const sized = fits(size.width) && fits(size.depth) && fits(size.height);
      set({
        upload: model_url,
        ...(sized
          ? { width: show(size.width), depth: show(size.depth), height: show(size.height) }
          : {}),
      });
      setNote(
        sized
          ? `Розміри взято з моделі: ${show(size.width)} × ${show(size.depth)} × ${show(size.height)} см. Їх можна змінити — модель розтягнеться.`
          : "Модель завантажено. Розміри в ній незвичні, тому задайте їх самі.",
      );
    } catch (e) {
      noteAuthError(e);
      setError(
        e instanceof ApiError ? e.message : "Не вдалося прочитати модель. Перевірте файл .glb",
      );
    }
    setBusy(false);
  };
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {form.upload ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-[13px] text-success">
              <Box size={16} /> Модель .glb
            </span>
            <Button className="h-8" disabled={busy} onClick={() => input.current?.click()}>Замінити</Button>
            <Button className="h-8" disabled={busy} onClick={() => { set({ upload: "" }); setNote(null); }}>
              Прибрати
            </Button>
          </>
        ) : (
          <Button disabled={busy} onClick={() => input.current?.click()}>
            <Upload size={15} /> {busy ? "Завантаження…" : "Завантажити модель .glb"}
          </Button>
        )}
        <input
          ref={input}
          type="file"
          accept=".glb,model/gltf-binary"
          aria-label="Файл моделі .glb"
          className="hidden"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error && <p role="alert" className="mt-1 text-[12px] text-danger">{error}</p>}
      {note && <p role="status" className="mt-1 text-[12px] text-ink-2">{note}</p>}
      {!error && !note && !form.upload && (
        <p className="mt-1 text-[12px] text-ink-3">
          Формат GLB до {MODEL_MAX_MB} МБ, наприклад із Blender чи SketchUp. Перед — у бік +Z.
        </p>
      )}
    </div>
  );
}

function useForm<T extends object>(
  initial: T,
  parse: (form: T) => Parsed<T>,
  path: string,
  id: string | undefined,
  onSaved: () => void,
) {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Errors<T>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<T>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const { body, errors: found } = parse(form);
    setErrors(found ?? {});
    if (!body) return;
    setBusy(true);
    setFailure(null);
    try {
      await api(
        id ? `${path}/${encodeURIComponent(id)}` : path,
        id ? "PUT" : "POST",
        body,
      );
      onSaved();
    } catch (err) {
      noteAuthError(err);
      setFailure(err instanceof ApiError ? err.message : "Сталася помилка");
      setBusy(false);
    }
  };
  return { form, set, errors, failure, busy, submit };
}

function TextInput({
  label,
  value,
  error,
  onChange,
}: {
  label: string;
  value: string;
  error?: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block mb-1 text-[12px] text-ink-2">
        {label}
      </label>
      <input
        id={id}
        autoFocus
        maxLength={100}
        value={value}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-e` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full h-9 px-2.5 rounded-control border text-[13px] outline-none focus:border-accent ${error ? "border-danger" : "border-line"}`}
      />
      {error && (
        <p id={`${id}-e`} className="mt-1 text-[12px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Select<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  disabled?: boolean;
  onChange: (v: T) => void;
}) {
  return (
    <label className="block min-w-0 text-[12px] text-ink-2">
      {label}
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as T)}
        className="mt-1 w-full h-9 px-2 rounded-control border border-line bg-surface text-[13px] text-ink disabled:bg-canvas disabled:text-ink-3"
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

const entries = <K extends string>(o: Record<K, string>) =>
  Object.entries(o) as [K, string][];

function Shell({
  title,
  failure,
  busy,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  failure: string | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  children: ReactNode;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <form noValidate onSubmit={onSubmit} className="space-y-3.5">
        {children}
        {failure && (
          <p role="alert" className="text-[13px] text-danger">
            {failure}
          </p>
        )}
        <div className="pt-1.5 flex justify-end gap-2">
          <Button onClick={onClose}>Скасувати</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Зберегти
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface DialogProps<T> {
  /** null — додаємо новий. */
  value: T | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ItemDialog({
  value,
  onClose,
  onSaved,
}: DialogProps<CatalogItem>) {
  const { form, set, errors, failure, busy, submit } = useForm(
    value ? itemToForm(value) : newItem(),
    parseItemForm,
    "/admin/catalog-items",
    value?.id,
    onSaved,
  );
  // Меблі не можна перетворити на двері й навпаки.
  const categories = entries(CATEGORY_LABELS).filter(
    ([c]) => !value || isOpening(c) === isOpening(value.category),
  );
  const models: [string, string][] = [
    ["", "Проста коробка"],
    ...OBJECTS.map((o): [string, string] => [o.id, o.name]),
  ];
  return (
    <Shell
      title={value ? "Змінити об'єкт" : "Новий об'єкт"}
      failure={failure}
      busy={busy}
      onClose={onClose}
      onSubmit={(e) => void submit(e)}
    >
      <TextInput
        label="Назва"
        value={form.name}
        error={errors.name}
        onChange={(name) => set({ name })}
      />
      <Select
        label="Категорія"
        value={form.category}
        options={categories}
        onChange={(category) => set({ category })}
      />
      <div className="grid grid-cols-3 gap-3">
        <Field label="Ширина" unit="см" value={form.width} error={errors.width} onChange={(width) => set({ width })} />
        <Field label="Глибина" unit="см" value={form.depth} error={errors.depth} onChange={(depth) => set({ depth })} />
        <Field label="Висота" unit="см" value={form.height} error={errors.height} onChange={(height) => set({ height })} />
      </div>
      {!isOpening(form.category) && (
        <>
          <PhotoField value={form.photo} onChange={(photo) => set({ photo })} />
          <div>
            <Select
              label="3D-модель"
              value={form.upload ? "" : form.model}
              options={form.upload ? [["", "Власна модель .glb"]] : models}
              disabled={!!form.upload}
              onChange={(model) => set({ model })}
            />
            <div className="mt-2">
              <ModelUpload form={form} set={set} />
            </div>
          </div>
        </>
      )}
      {value && (
        <p className="text-[12px] text-ink-2">
          Розміри предметів, які вже стоять у проєктах, не зміняться.
        </p>
      )}
    </Shell>
  );
}

export function MaterialDialog({
  value,
  onClose,
  onSaved,
}: DialogProps<Material>) {
  const { form, set, errors, failure, busy, submit } = useForm(
    value ? materialToForm(value) : newMaterial(),
    parseMaterialForm,
    "/admin/materials",
    value?.id,
    onSaved,
  );
  const { colors } = form;
  return (
    <Shell
      title={value ? "Змінити матеріал" : "Новий матеріал"}
      failure={failure}
      busy={busy}
      onClose={onClose}
      onSubmit={(e) => void submit(e)}
    >
      <TextInput
        label="Назва"
        value={form.name}
        error={errors.name}
        onChange={(name) => set({ name })}
      />
      <div className="grid grid-cols-2 gap-3">
        <Select
          label="Поверхня"
          value={form.surface}
          disabled={!!value}
          options={entries(SURFACE_LABELS)}
          // Плінтус продається лише штуками, інші поверхні — не штуками.
          onChange={(surface) =>
            set({
              surface,
              unit:
                surface === "baseboard"
                  ? "piece"
                  : form.unit === "piece"
                    ? "m2"
                    : form.unit,
            })
          }
        />
        <Select
          label="Продається"
          value={form.unit}
          options={entries(UNIT_LABELS).filter(
            ([u]) => (u === "piece") === (form.surface === "baseboard"),
          )}
          onChange={(unit) => set({ unit })}
        />
        <Field
          label={form.unit === "piece" ? "Довжина планки" : "Вистачає на"}
          unit={form.unit === "piece" ? "м" : "м²"}
          value={form.unit === "m2" ? "1" : form.coverage}
          disabled={form.unit === "m2"}
          error={errors.coverage}
          onChange={(coverage) => set({ coverage })}
        />
        <Field
          label="Ціна (можна пусто)"
          unit="грн"
          value={form.price}
          error={errors.price}
          onChange={(price) => set({ price })}
        />
      </div>
      <Select
        label="Малюнок"
        value={form.pattern}
        options={entries(PATTERN_LABELS).filter(([p]) => PATTERNS.includes(p))}
        onChange={(pattern) => set({ pattern })}
      />
      <fieldset>
        <legend className="mb-1 text-[12px] text-ink-2">
          Кольори (перший — типовий)
        </legend>
        <div className="flex flex-wrap items-center gap-2">
          {colors.map((c, i) => (
            <span
              key={i}
              className="flex items-center rounded-control border border-line"
            >
              <img
                src={swatchUrl(form.pattern, c)}
                alt=""
                className="size-9 rounded-l-[9px] object-cover"
              />
              <input
                type="color"
                aria-label={`Колір ${i + 1}`}
                value={c}
                onChange={(e) =>
                  set({
                    colors: colors.map((x, j) =>
                      j === i ? e.target.value : x,
                    ),
                  })
                }
                className="w-9 h-9 p-1 bg-transparent cursor-pointer"
              />
              {colors.length > 1 && (
                <IconButton
                  label={`Прибрати колір ${i + 1}`}
                  onClick={() =>
                    set({ colors: colors.filter((_, j) => j !== i) })
                  }
                >
                  <X size={14} />
                </IconButton>
              )}
            </span>
          ))}
          {colors.length < COLORS_MAX && (
            <IconButton
              label="Додати колір"
              onClick={() => set({ colors: [...colors, "#cccccc"] })}
            >
              <Plus size={17} />
            </IconButton>
          )}
        </div>
      </fieldset>
      {value && (
        <p className="text-[12px] text-ink-2">
          Нова ціна вплине на всі проєкти з цим матеріалом, де немає власної
          ціни.
        </p>
      )}
    </Shell>
  );
}
