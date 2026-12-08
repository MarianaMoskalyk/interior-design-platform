import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Box, Menu, X } from "lucide-react";
import { NAV } from "./content";
import type { SectionId } from "./content";
import StartLink from "./StartLink";

interface Props {
  active: SectionId;
  scrolled: boolean;
  onNavigate: (id: SectionId) => void;
  /** Увійшли: «Мої проєкти»; гість: «Увійти»; null — ще невідомо. */
  signedIn: boolean | null;
}

const navLink = (on: boolean) =>
  `relative py-2 text-[15px] font-medium transition-colors ${on ? "text-lp-accent-strong" : "text-lp-text hover:text-lp-heading"}`;

/** Липка шапка: прозора вгорі, а під час прокрутки — напівпрозора з розмиттям. */
export default function Header({ active, scrolled, onNavigate, signedIn }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  const go = (id: SectionId) => {
    if (!open) return onNavigate(id);
    // Спершу ховаємо меню, інакше сторінка зсунеться вже під час прокрутки.
    setOpen(false);
    setTimeout(() => onNavigate(id), 0);
  };
  const account =
    signedIn === null ? null : signedIn ? (
      <Link to="/dashboard" className="text-[15px] font-medium text-lp-text hover:text-lp-heading">
        Мої проєкти
      </Link>
    ) : (
      <Link
        to="/login"
        state={{ mode: "login" }}
        className="text-[15px] font-medium text-lp-text hover:text-lp-heading"
      >
        Увійти
      </Link>
    );

  return (
    <header
      className={`sticky top-0 z-30 transition-[background-color,box-shadow,backdrop-filter] duration-300 ${
        scrolled || open
          ? "bg-white/70 backdrop-blur-xl shadow-lp-sm"
          : "bg-transparent"
      }`}
    >
      <div className="max-w-[1240px] mx-auto h-[72px] px-4 sm:px-8 flex items-center gap-6">
        <button
          type="button"
          onClick={() => go("top")}
          className="mr-auto flex items-center gap-2.5 font-display text-[19px] font-bold text-lp-heading whitespace-nowrap"
          aria-label="RoomPlan AI, на початок сторінки"
        >
          <Box size={32} strokeWidth={1.8} aria-hidden className="text-lp-accent" />
          RoomPlan AI
        </button>
        <nav aria-label="Розділи сторінки" className="hidden lg:block">
          <ul className="flex items-center gap-8">
            {NAV.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => go(n.id)}
                  aria-current={active === n.id ? "true" : undefined}
                  className={navLink(active === n.id)}
                >
                  {n.label}
                  <span
                    aria-hidden
                    className={`absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-lp-accent transition-transform duration-300 origin-left ${active === n.id ? "scale-x-100" : "scale-x-0"}`}
                  />
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="hidden lg:flex items-center gap-5 ml-auto">
          {account}
          <StartLink signedIn={signedIn} size="sm" />
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="landing-menu"
          aria-label={open ? "Закрити меню" : "Відкрити меню"}
          className="lg:hidden size-11 grid place-items-center rounded-full text-lp-heading hover:bg-white/70"
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
      {open && (
        <nav
          id="landing-menu"
          aria-label="Розділи сторінки"
          className="lg:hidden border-t border-lp-line px-4 sm:px-8 pb-5 motion-safe:animate-rise"
        >
          <ul className="py-2">
            {NAV.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => go(n.id)}
                  aria-current={active === n.id ? "true" : undefined}
                  className={`w-full text-left ${navLink(active === n.id)} py-3`}
                >
                  {n.label}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-5">
            <StartLink signedIn={signedIn} size="sm" />
            {account}
          </div>
        </nav>
      )}
    </header>
  );
}
