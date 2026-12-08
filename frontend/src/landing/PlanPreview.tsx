import { useState } from "react";
import { PREVIEW } from "./content";

type View = "2d" | "3d";

const VIEWS: { value: View; label: string }[] = [
  { value: "2d", label: "2D" },
  { value: "3d", label: "3D" },
];

/** Зображення, що плавно з'являється чи зникає; обидва лежать одне на одному. */
function Layer({ img, shown, eager }: { img: (typeof PREVIEW)["plan"]; shown: boolean; eager?: boolean }) {
  return (
    <img
      src={img.src}
      width={img.width}
      height={img.height}
      alt={shown ? img.alt : ""}
      aria-hidden={!shown}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={`absolute inset-0 m-auto max-w-full max-h-full object-contain transition duration-500 ease-out motion-reduce:transition-none ${
        shown ? "opacity-100 scale-100" : "opacity-0 scale-95"
      }`}
    />
  );
}

/**
 * Прев'ю: картка з планом або 3D і перемикач над нею; поруч зі стрілкою —
 * другий вигляд тієї ж квартири. Лише зображення, без Three.js.
 */
export default function PlanPreview() {
  const [view, setView] = useState<View>("2d");
  const main = view === "2d" ? PREVIEW.plan : PREVIEW.room;
  const other = view === "2d" ? PREVIEW.room : PREVIEW.plan;

  return (
    <div className="relative">
      <div className="relative w-full max-w-[420px] sm:w-[62%] lg:w-[58%]">
        <div
          role="group"
          aria-label="Вигляд прев'ю"
          className="absolute -top-5 left-1/2 -translate-x-1/2 z-10 flex p-1 gap-1 rounded-full bg-white/85 backdrop-blur shadow-lp-sm"
        >
          {VIEWS.map((v) => (
            <button
              key={v.value}
              type="button"
              aria-pressed={view === v.value}
              onClick={() => setView(v.value)}
              className={`h-9 min-w-14 px-4 rounded-full text-[14px] font-semibold transition-colors ${
                view === v.value ? "bg-lp-accent text-white" : "text-lp-text hover:text-lp-heading"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <figure
          className="relative aspect-[1/1] rounded-lp-lg bg-white/90 backdrop-blur border border-white shadow-lp p-5 sm:p-6 sm:-rotate-2 transition-transform duration-500 hover:rotate-0 motion-reduce:transform-none"
          aria-live="polite"
        >
          <div className="relative w-full h-full">
            <Layer img={PREVIEW.plan} shown={view === "2d"} eager />
            <Layer img={PREVIEW.room} shown={view === "3d"} />
          </div>
          <figcaption className="sr-only">{main.alt}</figcaption>
        </figure>
      </div>

      {/* Другий вигляд поруч — лише на ширших екранах, як підказка. */}
      <svg
        aria-hidden
        viewBox="0 0 90 40"
        className="hidden sm:block absolute left-[60%] lg:left-[56%] top-[6%] w-[14%] text-lp-heading/70"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        <path d="M4 30 C 25 6, 55 4, 80 16" />
        <path d="M70 8 L 81 16 L 69 23" />
      </svg>
      <button
        type="button"
        onClick={() => setView(view === "2d" ? "3d" : "2d")}
        aria-label={`Показати ${view === "2d" ? "3D" : "2D"}`}
        className="hidden sm:block absolute right-0 top-[18%] w-[40%] lg:w-[44%] transition duration-300 hover:-translate-y-1 hover:scale-[1.02] motion-reduce:transform-none"
      >
        <img
          src={other.src}
          width={other.width}
          height={other.height}
          alt=""
          loading="lazy"
          decoding="async"
          className={`w-full h-auto drop-shadow-[0_18px_28px_rgba(30,42,120,0.25)] ${
            view === "3d" ? "rounded-lp bg-white/90 p-3" : ""
          }`}
        />
      </button>
    </div>
  );
}
