import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

export interface MenuItem {
  label: string;
  icon: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface Props {
  label: string;
  trigger: ReactNode;
  triggerClass: string;
  items: MenuItem[];
  header?: ReactNode;
  /** Куди відкривати меню. */
  up?: boolean;
  className?: string;
}

const MENU_ROOM = 250; // найвище меню й нижня панель, px

/** Кнопка з меню: стрілки, Esc і клік поза меню працюють. */
export function Menu({
  label,
  trigger,
  triggerClass,
  items,
  header,
  up,
  className = "relative",
}: Props) {
  const [open, setOpen] = useState(false);
  const [noRoom, setNoRoom] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current
      ?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')
      ?.focus();
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "Tab") {
      setOpen(false);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const list = [
      ...root.current!.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not(:disabled)',
      ),
    ];
    const at = list.indexOf(document.activeElement as HTMLElement);
    const step = e.key === "ArrowDown" ? 1 : -1;
    list[(at + step + list.length) % list.length]?.focus();
  };

  return (
    <div ref={root} className={className} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          // Унизу екрана меню відкриваємо вгору, щоб воно не обрізалося.
          const { bottom } = e.currentTarget.getBoundingClientRect();
          setNoRoom(bottom + MENU_ROOM > window.innerHeight);
          setOpen((v) => !v);
        }}
        className={triggerClass}
      >
        {trigger}
      </button>
      {open && (
        <div
          className={`absolute right-0 z-30 min-w-48 p-1.5 rounded-control border border-line bg-surface shadow-xl ${
            up || noRoom ? "bottom-full mb-1" : "top-full mt-1"
          }`}
        >
          {header}
          <div role="menu" aria-label={label}>
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
                className={`w-full h-10 px-2.5 flex items-center gap-2.5 rounded-lg text-left text-[13px] enabled:hover:bg-canvas disabled:opacity-45 ${
                  item.danger ? "text-danger" : "text-ink"
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
