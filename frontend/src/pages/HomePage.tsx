import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "@fontsource-variable/manrope";
import { parseProject } from "../api/projectData";
import { FINISHES } from "../calc/estimate";
import {
  MEASURE_LABELS,
  SURFACE_LABELS,
  UNIT_LABELS,
} from "../editor/catalogData";
import { num, num2, uah2 } from "../editor/format";
import { estimateScene, findMaterial } from "../editor/useEstimate";
import RoomImage from "../projects/RoomImage";
import { TEMPLATES } from "../projects/templates";
import { useAuth } from "../store/auth";
import { loadCatalog } from "../store/catalog";
import { Segmented } from "../ui";
import { NAV } from "../landing/content";
import type { SectionId } from "../landing/content";
import Header from "../landing/Header";
import Hero from "../landing/Hero";
import StartLink from "../landing/StartLink";

const DEMO = TEMPLATES.filter((t) => t.id !== "empty");

const STEPS = [
  {
    title: "Накресліть кімнати",
    text: "Змініть стіни, додайте інші кімнати, двері та вікна.",
  },
  {
    title: "Розставте меблі",
    text: "Перетягуйте предмети на плані або в 3D. Редактор покаже, якщо щось заважає.",
  },
  {
    title: "Отримайте кошторис",
    text: "Виберіть матеріали. Площа, кількість і вартість рахуються одразу.",
  },
];

/** Приклад кімнати зі справжнім розрахунком. */
function Demo() {
  const [id, setId] = useState(DEMO[0].id);
  // Спершу вбудовані ціни, а після відповіді сервера — актуальні.
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void loadCatalog().then((ok) => active && ok && setVersion(1));
    return () => {
      active = false;
    };
  }, []);

  const rooms = useMemo(
    () =>
      DEMO.map((t) => {
        const scene = parseProject(t.build());
        // У шаблонах одна кімната.
        const first = scene && estimateScene(scene).rooms[0];
        return { id: t.id, scene, first };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );
  const { scene, first } = rooms.find((r) => r.id === id)!;

  return (
    <section
      aria-label="Приклад розрахунку"
      className="rounded-panel border border-line bg-surface overflow-hidden"
    >
      <Segmented
        label="Приклад кімнати"
        value={id}
        onChange={setId}
        options={DEMO.map((t) => ({ value: t.id, label: t.title }))}
        className="m-3"
      />
      <RoomImage
        cacheKey={`home:${id}:${version}`}
        scene={scene}
        scale={2}
        className="w-full aspect-[3/2]"
      />
      {first && (
        <div className="p-4" aria-live="polite">
          <table className="w-full text-[13px] tabular-nums">
            <thead className="sr-only">
              <tr>
                <th>Поверхня</th>
                <th>Площа</th>
                <th>Кількість</th>
                <th>Вартість</th>
              </tr>
            </thead>
            <tbody>
              {FINISHES.filter(
                (s) => s !== "tile" || first.estimate.surfaces.tile.area > 0,
              ).map((s) => {
                const e = first.estimate.surfaces[s];
                const m = findMaterial(first.room.surfaces[s].materialId);
                return (
                  <tr key={s} className="border-b border-line">
                    <th className="py-2 text-left font-medium">
                      {SURFACE_LABELS[s]}
                    </th>
                    <td className="py-2 pl-2 text-right text-ink-2">
                      {num2(e.area)} {MEASURE_LABELS[s]}
                    </td>
                    <td className="py-2 pl-2 text-right text-ink-2">
                      {m && e.quantity !== null
                        ? `${num(e.quantity)} ${UNIT_LABELS[m.unit]}`
                        : "—"}
                    </td>
                    <td className="py-2 pl-2 text-right">
                      {e.cost === null ? "—" : uah2(e.cost)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 flex items-baseline justify-between gap-2 font-semibold text-accent-strong">
            <span className="text-[14px]">
              {first.estimate.hasUnknownCost
                ? "Разом, без невідомих цін"
                : "Матеріали разом"}
            </span>
            <span className="text-[20px] tabular-nums whitespace-nowrap">
              {uah2(first.estimate.total)}
            </span>
          </p>
          <p className="mt-1 text-[12px] text-ink-2">
            Орієнтовно: лише оздоблення, без меблів і робіт. Запас 10 %
            враховано.
          </p>
        </div>
      )}
    </section>
  );
}

export default function HomePage() {
  const status = useAuth((s) => s.status);
  const signedIn = status === "loading" ? null : status === "user";
  const page = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<SectionId>("top");

  // Активний пункт меню — розділ, що зараз у верхній частині екрана.
  useEffect(() => {
    const root = page.current;
    if (!root) return;
    const seen = new Map<SectionId, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id as SectionId, e.isIntersecting);
        const first = NAV.findLast((n) => seen.get(n.id));
        if (first) setActive(first.id);
      },
      { root, rootMargin: "-30% 0px -60% 0px" },
    );
    for (const n of NAV) {
      const el = document.getElementById(n.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  const navigate = (id: SectionId) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior = reduce ? "auto" : "smooth";
    if (id === "top") page.current?.scrollTo({ top: 0, behavior });
    else document.getElementById(id)?.scrollIntoView({ behavior, block: "start" });
    setActive(id);
  };

  return (
    <div
      ref={page}
      onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
      className="h-full overflow-y-auto bg-surface text-ink font-sans"
    >
      <Header active={active} scrolled={scrolled} onNavigate={navigate} signedIn={signedIn} />

      <main>
        <Hero signedIn={signedIn} />

        <section id="about" className="scroll-mt-20 max-w-[1200px] mx-auto px-4 sm:px-8 py-12 lg:py-16">
          <h2 className="mb-8 text-[24px] sm:text-[28px] font-bold">
            Як це працює
          </h2>
          <ol className="grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span
                  aria-hidden
                  className="mb-4 size-9 grid place-items-center rounded-full bg-accent-soft text-[15px] font-semibold text-accent-strong"
                >
                  {i + 1}
                </span>
                <h3 className="mb-1.5 text-[17px] font-semibold">{s.title}</h3>
                <p className="text-[15px] leading-relaxed text-ink-2">
                  {s.text}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section id="templates" className="scroll-mt-20 bg-canvas">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-12 lg:py-16 grid gap-8 lg:grid-cols-[1fr_1.1fr] items-center">
            <div>
              <h2 className="text-[24px] sm:text-[28px] font-bold">Почніть із шаблону</h2>
              <p className="mt-3 max-w-[460px] text-[16px] leading-relaxed text-ink-2">
                Виберіть готову кімнату: площа, кількість і вартість матеріалів рахуються одразу.
              </p>
            </div>
            <Demo />
          </div>
        </section>

        <section id="pricing" className="scroll-mt-20 bg-accent-soft">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div>
              <h2 className="text-[22px] sm:text-[26px] font-bold">
                Почніть із порожньої кімнати або готового шаблону
              </h2>
              <p className="mt-1 text-[15px] text-ink-2">Усі можливості — безкоштовно.</p>
            </div>
            <StartLink signedIn={signedIn} size="sm" />
          </div>
        </section>
      </main>

      <footer
        id="contacts"
        className="scroll-mt-20 max-w-[1200px] mx-auto px-4 sm:px-8 py-6 flex flex-wrap justify-between gap-x-6 gap-y-2 text-[13px] text-ink-2"
      >
        <span>RoomPlan AI — дипломний проєкт. Розрахунки орієнтовні.</span>
        <Link to="/help" className="text-accent-strong underline">
          Довідка
        </Link>
      </footer>
    </div>
  );
}
