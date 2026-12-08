// Базові елементи дизайн-системи. Кольори — лише з токенів index.css.
import { useEffect, useId, useRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Box, X } from "lucide-react";

const cx = (...parts: (string | false | undefined)[]) =>
  parts.filter(Boolean).join(" ");

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "outline" | "brand" | "danger";
};

const VARIANTS = {
  primary: "bg-accent text-white enabled:hover:bg-accent-strong",
  outline:
    "bg-surface border border-line text-ink enabled:hover:border-accent-line enabled:hover:bg-accent-soft",
  brand:
    "bg-accent-strong text-white enabled:hover:brightness-110",
  danger: "bg-danger text-white enabled:hover:brightness-110",
};

export function Button({
  variant = "outline",
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "h-9 px-3 inline-flex items-center justify-center gap-2 rounded-control text-[13px] font-medium whitespace-nowrap transition-colors disabled:opacity-45 disabled:cursor-not-allowed",
        VARIANTS[variant],
        className,
      )}
    />
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  active?: boolean;
};

export function IconButton({
  label,
  active,
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      {...rest}
      className={cx(
        "size-9 grid place-items-center rounded-control transition-colors disabled:opacity-40 disabled:cursor-not-allowed",
        active
          ? "bg-accent text-white"
          : "text-ink-2 enabled:hover:bg-accent-soft enabled:hover:text-accent-strong",
        className,
      )}
    />
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
  /** Багато варіантів: переносити на другий рядок, а не вилазити за край. */
  wrap?: boolean;
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  wrap,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cx("flex p-1 gap-1 rounded-control bg-canvas", wrap && "flex-wrap", className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "h-8 px-2.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors",
            wrap ? "flex-auto" : "flex-1",
            o.value === value
              ? "bg-accent text-white"
              : "text-ink-2 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
  unit?: string;
  error?: string | null;
  disabled?: boolean;
  onChange?: (value: string) => void;
}

export function Field({
  label,
  value,
  unit,
  error,
  disabled,
  onChange,
}: FieldProps) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block mb-1 text-[12px] text-ink-2">
        {label}
      </label>
      <div
        className={cx(
          "h-9 flex items-center rounded-control border bg-surface px-2.5 focus-within:border-accent",
          error ? "border-danger" : "border-line",
          disabled && "bg-canvas",
        )}
      >
        <input
          id={id}
          inputMode="decimal"
          value={value}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-e` : undefined}
          onChange={(e) => onChange?.(e.target.value)}
          className="w-full min-w-0 bg-transparent text-[13px] tabular-nums outline-none disabled:text-ink-3"
        />
        {unit && <span className="pl-1 text-[12px] text-ink-3 whitespace-nowrap">{unit}</span>}
      </div>
      {error && (
        <p id={`${id}-e`} className="mt-1 text-[12px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function Panel({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-panel border border-line bg-surface">
      <header className="h-12 px-4 flex items-center gap-2.5 border-b border-line">
        {icon && <span className="text-accent">{icon}</span>}
        <h2 className="flex-1 text-[15px] font-semibold truncate">{title}</h2>
        {action}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Ширше вікно: для креслень і попереднього перегляду. */
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Нативний <dialog>: Esc, пастка фокуса й затемнення — від браузера.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className={`m-auto ${wide ? "w-[min(760px,calc(100vw-32px))]" : "w-[min(400px,calc(100vw-32px))]"} rounded-panel bg-surface text-ink p-0 shadow-2xl backdrop:bg-ink/35`}
    >
      <div className="p-5">
        <header className="mb-4 flex items-center justify-between">
          <h2 className="text-[17px] font-semibold">{title}</h2>
          <IconButton label="Закрити" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/**
 * Логотип RoomPlan AI — однаковий на всіх сторінках: синій куб і назва шрифтом Manrope.
 * Розмір тексту задає батьківський елемент, size — розмір куба.
 */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5 whitespace-nowrap font-display font-bold tracking-[-0.01em] text-lp-heading">
      <Box size={size} strokeWidth={1.8} aria-hidden className="shrink-0 text-lp-accent" />
      RoomPlan AI
    </span>
  );
}
