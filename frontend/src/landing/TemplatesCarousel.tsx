import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { parseProject } from "../api/projectData";
import { FINISHES } from "../calc/estimate";
import {
  MEASURE_LABELS,
  SURFACE_LABELS,
  UNIT_LABELS,
} from "../editor/catalogData";
import { num, num2, uah2 } from "../editor/format";
import { estimateScene, findMaterial } from "../editor/useEstimate";
import type { SceneEstimate } from "../editor/useEstimate";
import RoomImage from "../projects/RoomImage";
import { TEMPLATES } from "../projects/templates";
import { loadCatalog } from "../store/catalog";
import { Modal } from "../ui";

const DEMO = TEMPLATES.filter((t) => t.id !== "empty");

type Item = {
  id: string;
  title: string;
  text: string;
  scene: ReturnType<typeof parseProject>;
  estimate: SceneEstimate | null;
  /** Площа підлоги всіх кімнат, м². */
  area: number;
};
type RoomEstimate = SceneEstimate["rooms"][number];

/** Шаблони з готовим розрахунком: спершу вбудовані ціни, потім серверні. */
function useTemplates() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void loadCatalog().then((ok) => active && ok && setVersion(1));
    return () => {
      active = false;
    };
  }, []);
  const items = useMemo<Item[]>(
    () =>
      DEMO.map((t) => {
        const scene = parseProject(t.build());
        const estimate = scene ? estimateScene(scene) : null;
        const area = (estimate?.rooms ?? []).reduce(
          (n, r) => n + r.estimate.surfaces.floor.area,
          0,
        );
        return { id: t.id, title: t.title, text: t.text, scene, estimate, area };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );
  return { items, version };
}

/** Ширина екрана від md: на телефоні видно лише сусідні картки. */
function useWide() {
  const query = "(min-width: 768px)";
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

function RoomTable({ first }: { first: RoomEstimate }) {
  return (
      <table className="w-full sm:table-fixed text-[13px] sm:text-[14px] tabular-nums">
        <thead>
          <tr className="text-left text-[12px] text-ink-2">
            <th className="sm:w-[34%] pb-2 font-medium">Поверхня</th>
            <th className="pb-2 pl-2 text-right font-medium">Площа</th>
            <th className="pb-2 pl-2 text-right font-medium">Кількість</th>
            <th className="pb-2 pl-2 text-right font-medium">Вартість</th>
          </tr>
        </thead>
        <tbody>
          {FINISHES.filter(
            (s) => s !== "tile" || first.estimate.surfaces.tile.area > 0,
          ).map((s) => {
            const e = first.estimate.surfaces[s];
            const m = findMaterial(first.room.surfaces[s].materialId);
            return (
              <tr key={s} className="border-t border-line">
                <th className="py-2 text-left font-medium">
                  {SURFACE_LABELS[s]}
                  {m && (
                    <span className="block text-[12px] font-normal text-ink-2">
                      {m.name}
                    </span>
                  )}
                </th>
                <td className="py-2 pl-2 text-right text-ink-2 whitespace-nowrap">
                  {num2(e.area)} {MEASURE_LABELS[s]}
                </td>
                <td className="py-2 pl-2 text-right text-ink-2">
                  {m && e.quantity !== null
                    ? `${num(e.quantity)} ${UNIT_LABELS[m.unit]}`
                    : "—"}
                </td>
                <td className="py-2 pl-2 text-right whitespace-nowrap">
                  {e.cost === null ? "—" : uah2(e.cost)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
  );
}

function EstimateTable({ estimate }: { estimate: SceneEstimate }) {
  const many = estimate.rooms.length > 1;
  return (
    <>
      <div className="max-h-[60vh] overflow-y-auto">
        {estimate.rooms.map((r) => (
          <section key={r.room.id} className={many ? "mb-4" : undefined}>
            {many && (
              <h3 className="mb-1 flex justify-between gap-2 text-[15px] font-semibold text-lp-heading">
                {r.room.name}
                <span className="tabular-nums">{uah2(r.estimate.total)}</span>
              </h3>
            )}
            <RoomTable first={r} />
          </section>
        ))}
      </div>
      <p className="mt-3 flex items-baseline justify-between gap-2 border-t border-line pt-3 font-semibold text-lp-heading">
        <span className="text-[14px]">
          {estimate.hasUnknownCost
            ? "Разом, без невідомих цін"
            : "Матеріали разом"}
        </span>
        <span className="text-[20px] tabular-nums whitespace-nowrap">
          {uah2(estimate.total)}
        </span>
      </p>
      <p className="mt-1 text-[12px] text-ink-2">
        Орієнтовно: лише оздоблення, без меблів і робіт. Запас 10 % враховано.
      </p>
    </>
  );
}

/** Куди веде «Використати шаблон»: гостя — спершу на реєстрацію. */
function UseLink({ id, signedIn }: { id: string; signedIn: boolean | null }) {
  const to = `/planner?template=${id}`;
  return (
    <Link
      to={signedIn ? to : "/login"}
      state={signedIn ? undefined : { mode: "register", from: to }}
      className="group inline-flex h-10 items-center gap-2 rounded-full bg-lp-accent px-4 text-[14px] font-semibold text-white shadow-lp-sm transition hover:bg-lp-accent-strong"
    >
      Використати шаблон
      <ArrowRight
        size={16}
        aria-hidden
        className="transition-transform group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0"
      />
    </Link>
  );
}

const glass =
  "border border-white/70 bg-white/55 backdrop-blur-xl shadow-lp";
/** Картки стоять одна за одною, тож непрозорі: задні не просвічують. */
const card = "border border-white bg-white shadow-lp";

/** Карусель шаблонів у 3D-перспективі: центральна картка й нахилені сусідні. */
export default function TemplatesCarousel({
  signedIn,
}: {
  signedIn: boolean | null;
}) {
  const { items, version } = useTemplates();
  const wide = useWide();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const swipe = useRef<{ x: number; id: number } | null>(null);
  const n = items.length;
  const go = (to: number) => setIndex(((to % n) + n) % n);
  const current = items[index];
  const key = (id: string) => `home:${id}:${version}`;

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") go(index - 1);
    else if (e.key === "ArrowRight") go(index + 1);
    else return;
    e.preventDefault();
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") swipe.current = { x: e.clientX, id: e.pointerId };
  };
  const onUp = (e: PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
  };

  // Найкоротший шлях по колу: остання картка стоїть ліворуч від першої.
  const offset = (i: number) => {
    let d = i - index;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  };
  const reach = wide ? 2 : 1;
  const shift = wide ? 62 : 74;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Шаблони кімнат"
      onKeyDown={onKey}
    >
      <div
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (swipe.current = null)}
        className="relative h-[410px] sm:h-[470px] [perspective:1400px] touch-pan-y select-none"
      >
        {items.map((t, i) => {
          const d = offset(i);
          const a = Math.abs(d);
          const hidden = a > reach;
          const active = d === 0;
          // Центральна картка без 3D-перетворень, щоб текст лишався чітким.
          const transform = active
            ? "translateX(-50%)"
            : [
                `translateX(${-50 + d * shift}%)`,
                `translateZ(${-a * 140}px)`,
                `rotateY(${-Math.sign(d) * Math.min(a, 2) * 22}deg)`,
                `scale(${1 - a * 0.08})`,
              ].join(" ");
          return (
            <article
              key={t.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} з ${n}: ${t.title}`}
              aria-hidden={!active}
              inert={!active}
              style={{
                transform,
                zIndex: 10 - a,
                opacity: hidden ? 0 : 1,
                visibility: hidden ? "hidden" : undefined,
              }}
              className={`absolute left-1/2 top-0 w-[min(80vw,420px)] lg:w-[460px] rounded-lp-lg p-2.5 ${card} transition-[transform,opacity] duration-500 ease-out motion-reduce:transition-none`}
            >
              <div className="relative overflow-hidden rounded-lp bg-gradient-to-br from-white via-lp-bg to-lp-bg-2">
                <RoomImage
                  cacheKey={key(t.id)}
                  scene={t.scene}
                  scale={2}
                  className="w-full aspect-[4/3] bg-transparent!"
                />
                <span
                  className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums text-lp-heading ${glass} shadow-none`}
                >
                  {i + 1} / {n}
                </span>
                {active && t.estimate && (
                  <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold text-lp-heading ${glass} shadow-none transition hover:bg-white/80`}
                  >
                    <Maximize2 size={14} aria-hidden />
                    Кошторис
                  </button>
                )}
              </div>
              <div className="px-2 pb-1 pt-3">
                <h3 className="font-display text-[19px] font-bold text-lp-heading">
                  {t.title}
                </h3>
                <p className="mt-0.5 text-[14px] text-lp-text">{t.text}</p>
                {t.estimate && (
                  <p className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] text-lp-text">
                    <span>
                      Підлога{" "}
                      <b className="font-semibold text-lp-heading tabular-nums">
                        {num2(t.area)} м²
                      </b>
                    </span>
                    <span>
                      Матеріали ≈{" "}
                      <b className="font-semibold text-lp-heading tabular-nums">
                        {uah2(t.estimate.total)}
                      </b>
                    </span>
                  </p>
                )}
              </div>
              {!active && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden
                  onClick={() => go(i)}
                  style={{ opacity: Math.min(a, 2) * 0.07 }}
                  className="absolute inset-0 cursor-pointer rounded-lp-lg bg-lp-bg-2"
                />
              )}
            </article>
          );
        })}
      </div>

      <p className="sr-only" aria-live="polite">
        {`${index + 1} з ${n}: ${current.title}`}
      </p>

      <div
        className={`mx-auto mt-6 flex w-full max-w-[600px] items-center gap-3 rounded-full p-2 ${glass}`}
      >
        <RoomImage
          cacheKey={key(current.id)}
          scene={current.scene}
          scale={2}
          className="size-11 shrink-0 rounded-full bg-lp-accent-soft! [&_img]:scale-150"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-lp-heading">
            {current.title}
          </span>
          <span className="block truncate text-[12px] text-lp-text">
            {current.text}
          </span>
        </span>
        <span className="hidden sm:block">
          <UseLink id={current.id} signedIn={signedIn} />
        </span>
        <button
          type="button"
          onClick={() => go(index - 1)}
          aria-label="Попередній шаблон"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-lp-heading shadow-lp-sm transition hover:bg-lp-accent-soft"
        >
          <ChevronLeft size={20} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => go(index + 1)}
          aria-label="Наступний шаблон"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-lp-heading shadow-lp-sm transition hover:bg-lp-accent-soft"
        >
          <ChevronRight size={20} aria-hidden />
        </button>
      </div>
      <div className="mt-4 flex justify-center sm:hidden">
        <UseLink id={current.id} signedIn={signedIn} />
      </div>

      <div className="mt-4 flex justify-center gap-2">
        {items.map((t, i) => (
          <button
            key={t.id}
            type="button"
            onClick={() => go(i)}
            aria-label={`Шаблон ${i + 1}: ${t.title}`}
            aria-current={i === index}
            className="grid h-6 place-items-center px-0.5"
          >
            <span
              className={`block h-2 rounded-full transition-all duration-300 ${i === index ? "w-6 bg-lp-accent" : "w-2 bg-lp-line"}`}
            />
          </button>
        ))}
      </div>

      {open && current.estimate && (
        <Modal
          title={`${current.title}: кошторис матеріалів`}
          onClose={() => setOpen(false)}
          wide
        >
          <EstimateTable estimate={current.estimate} />
          <div className="mt-4 flex justify-end">
            <UseLink id={current.id} signedIn={signedIn} />
          </div>
        </Modal>
      )}
    </div>
  );
}
