// Розділи головної сторінки після hero: як це працює, демо, що ви отримаєте,
// відгуки, заклик почати й підвал.
import { lazy, Suspense, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Box, Check, Play, Quote } from "lucide-react";
import { parseProject } from "../api/projectData";
import { FINISHES } from "../calc/estimate";
import { SURFACE_LABELS } from "../editor/catalogData";
import { num, uah2 } from "../editor/format";
import { estimateScene } from "../editor/useEstimate";
import { TEMPLATES } from "../projects/templates";
import { buildStages } from "../stages/stages";
import { DEMO_POINTS, NAV, PREVIEW, REVIEWS, STEPS } from "./content";
import type { SectionId } from "./content";
import Reveal from "./Reveal";
import StartLink from "./StartLink";

const VideoModal = lazy(() => import("./VideoModal"));

const glass = "border border-white/80 bg-white/65 backdrop-blur-xl shadow-lp";

function Heading({
  id,
  kicker,
  title,
  text,
}: {
  id: string;
  kicker: string;
  title: string;
  text?: string;
}) {
  return (
    <Reveal className="mx-auto mb-12 max-w-[640px] text-center">
      <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-lp-accent">
        {kicker}
      </p>
      <h2
        id={id}
        className="mt-3 font-display text-[28px] sm:text-[36px] font-extrabold leading-tight tracking-tight text-lp-heading text-balance"
      >
        {title}
      </h2>
      {text && (
        <p className="mt-4 text-[16px] sm:text-[17px] leading-relaxed text-lp-text">
          {text}
        </p>
      )}
    </Reveal>
  );
}

/** «Як це працює»: чотири кроки з номерами, на широкому екрані — зі з’єднувальною лінією. */
export function HowItWorks() {
  return (
    <section
      id="about"
      aria-labelledby="about-title"
      className="scroll-mt-20 bg-white"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-16 lg:py-24">
        <Heading
          id="about-title"
          kicker="Як це працює"
          title="Від порожньої кімнати до кошторису — за чотири кроки"
          text="RoomPlan AI допомагає спланувати інтер’єр і ремонт в одному місці: без креслярських програм і таблиць."
        />
        <ol className="relative grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <span
            aria-hidden
            className="absolute left-[12.5%] right-[12.5%] top-8 hidden h-px border-t-2 border-dashed border-lp-line lg:block"
          />
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <Reveal delay={i * 90} className="relative h-full text-center">
                <span className="relative mx-auto grid size-16 place-items-center rounded-full bg-lp-accent-soft text-lp-accent ring-8 ring-white">
                  <s.icon size={26} strokeWidth={1.8} aria-hidden />
                  <span className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full bg-lp-accent text-[12px] font-bold text-white">
                    {i + 1}
                  </span>
                </span>
                <h3 className="mt-5 font-display text-[18px] font-bold text-lp-heading">
                  {s.title}
                </h3>
                <p className="mx-auto mt-2 max-w-[260px] text-[15px] leading-relaxed text-lp-text">
                  {s.text}
                </p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Демо: постер із кнопкою відтворення; саме відео — у VideoModal. */
export function DemoSection() {
  const [video, setVideo] = useState(false);
  return (
    <section
      id="demo"
      aria-labelledby="demo-title"
      className="relative scroll-mt-20 overflow-hidden bg-gradient-to-b from-white to-lp-bg"
    >
      <div className="max-w-[1200px] mx-auto grid items-center gap-12 px-4 py-16 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:py-24">
        <Reveal>
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-lp-accent">
            Демо
          </p>
          <h2
            id="demo-title"
            className="mt-3 font-display text-[28px] sm:text-[36px] font-extrabold leading-tight tracking-tight text-lp-heading text-balance"
          >
            Подивіться, як народжується проєкт
          </h2>
          <p className="mt-4 max-w-[460px] text-[16px] sm:text-[17px] leading-relaxed text-lp-text">
            Коротке відео про весь шлях: від плану квартири до готового кошторису.
          </p>
          <ul className="mt-7 space-y-3">
            {DEMO_POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-[16px] text-lp-heading">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-lp-accent-soft text-lp-accent">
                  <Check size={16} strokeWidth={2.5} aria-hidden />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={120}>
          <button
            type="button"
            onClick={() => setVideo(true)}
            aria-label="Дивитись демо-відео"
            className={`group relative block w-full overflow-hidden rounded-lp-lg p-3 ${glass}`}
          >
            <span className="relative block aspect-[16/10] overflow-hidden rounded-lp bg-gradient-to-br from-white via-lp-bg to-lp-bg-2">
              <img
                src={PREVIEW.room.src}
                width={PREVIEW.room.width}
                height={PREVIEW.room.height}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 size-full object-contain p-6 transition duration-500 group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
              />
              <span className="absolute inset-0 bg-lp-heading/10" />
              <span className="absolute left-1/2 top-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-lp-accent text-white shadow-lp ring-8 ring-white/60 transition duration-200 group-hover:scale-110 motion-reduce:group-hover:scale-100">
                <Play size={30} className="ml-1 fill-white" aria-hidden />
              </span>
              <span className="absolute bottom-4 left-4 rounded-full bg-white/85 px-3 py-1 text-[13px] font-semibold text-lp-heading backdrop-blur">
                RoomPlan AI · огляд
              </span>
            </span>
          </button>
        </Reveal>
      </div>
      {video && (
        <Suspense fallback={null}>
          <VideoModal onClose={() => setVideo(false)} />
        </Suspense>
      )}
    </section>
  );
}

const FLAT = TEMPLATES.find((t) => t.id === "flat-2")!;

/** Справжній розрахунок для шаблону двокімнатної квартири: кошторис і етапи. */
let flatCache: ReturnType<typeof computeFlat> | undefined;
const flatOnce = () => (flatCache ??= computeFlat());

function computeFlat() {
  {
    const scene = parseProject(FLAT.build());
    if (!scene) return null;
    const e = estimateScene(scene);
    const costs = FINISHES.map((s) => ({
      s,
      cost: e.rooms.reduce((n, r) => n + (r.estimate.surfaces[s].cost ?? 0), 0),
    })).filter((c) => c.cost > 0);
    const stages = buildStages(scene);
    return { total: e.total, costs, stages };
  }
}

function Tile({
  title,
  text,
  className = "",
  delay,
  children,
}: {
  title: string;
  text: string;
  className?: string;
  delay?: number;
  children: ReactNode;
}) {
  return (
    <Reveal delay={delay} className={className}>
      <figure className={`flex h-full flex-col rounded-lp-lg p-3 ${glass}`}>
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-lp bg-gradient-to-br from-white via-lp-bg to-lp-bg-2">
          {children}
        </div>
        <figcaption className="px-2 pb-1 pt-3">
          <span className="block font-display text-[17px] font-bold text-lp-heading">
            {title}
          </span>
          <span className="block text-[14px] text-lp-text">{text}</span>
        </figcaption>
      </figure>
    </Reveal>
  );
}

/** «Що ви отримаєте»: план, 3D, кошторис і графік одного й того самого проєкту. */
export function Showcase() {
  const flat = flatOnce();
  const maxCost = Math.max(1, ...(flat?.costs.map((c) => c.cost) ?? []));
  const days = flat?.stages.reduce((n, s) => n + s.days, 0) ?? 0;
  const shown = (flat?.stages.slice(0, 7) ?? []).map((s, i, list) => ({
    ...s,
    start: list.slice(0, i).reduce((n, p) => n + p.days, 0),
  }));

  return (
    <section
      id="gallery"
      aria-labelledby="gallery-title"
      className="scroll-mt-20 bg-white"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-16 lg:py-24">
        <Heading
          id="gallery-title"
          kicker="Що ви отримаєте"
          title="Один проєкт — план, 3D, кошторис і графік"
          text="Ось що RoomPlan AI рахує для шаблону двокімнатної квартири (≈ 54 м²)."
        />
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 lg:grid-rows-[360px_360px]">
          <Tile
            title="2D-план"
            text="Кімнати з розмірами, двері, вікна й меблі"
            className="lg:row-span-2"
          >
            <img
              src={PREVIEW.plan.src}
              width={PREVIEW.plan.width}
              height={PREVIEW.plan.height}
              alt={PREVIEW.plan.alt}
              loading="lazy"
              decoding="async"
              className="mx-auto h-full max-h-[560px] w-full object-contain p-4 aspect-square lg:aspect-auto"
            />
          </Tile>
          <Tile
            title="3D-модель"
            text="Огляньте квартиру з будь-якого боку або пройдіться нею"
            className="lg:col-span-2"
            delay={90}
          >
            <img
              src={PREVIEW.room.src}
              width={PREVIEW.room.width}
              height={PREVIEW.room.height}
              alt={PREVIEW.room.alt}
              loading="lazy"
              decoding="async"
              className="mx-auto h-full w-full object-contain p-3 aspect-[16/9] lg:aspect-auto"
            />
          </Tile>
          <Tile
            title="Кошторис матеріалів"
            text="Площа, кількість і ціна для кожної поверхні"
            delay={180}
          >
            {flat && (
              <div className="flex h-full flex-col justify-center gap-2 px-5 py-4">
                {flat.costs.map((c) => (
                  <div key={c.s} className="text-[13px]">
                    <div className="flex justify-between gap-2 text-lp-heading">
                      <span>{SURFACE_LABELS[c.s]}</span>
                      <span className="tabular-nums text-lp-text">{uah2(c.cost)}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-lp-accent"
                        style={{ width: `${(c.cost / maxCost) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
                <p className="mt-1 flex justify-between border-t border-lp-line pt-2 text-[14px] font-bold text-lp-heading">
                  Разом <span className="tabular-nums">{uah2(flat.total)}</span>
                </p>
              </div>
            )}
          </Tile>
          <Tile
            title="Графік ремонту"
            text="Етапи, тривалість і дати з урахуванням вихідних"
            delay={270}
          >
            {flat && (
              <div className="flex h-full flex-col justify-center gap-2 px-5 py-4">
                {shown.map((s, i) => {
                  const left = (s.start / days) * 100;
                  return (
                    <div key={s.id} className="grid grid-cols-[130px_1fr] items-center gap-2 text-[12px]">
                      <span className="truncate text-lp-heading" title={s.title}>
                        {s.title}
                      </span>
                      <span className="relative h-3.5 rounded-full bg-white">
                        <span
                          className={`absolute inset-y-0 rounded-full ${i % 2 ? "bg-lp-accent/70" : "bg-lp-accent"}`}
                          style={{ left: `${left}%`, width: `max(${(s.days / days) * 100}%, 6px)` }}
                        />
                      </span>
                    </div>
                  );
                })}
                <p className="mt-1 flex justify-between border-t border-lp-line pt-2 text-[14px] font-bold text-lp-heading">
                  {`Етапів: ${flat.stages.length}`}
                  <span className="tabular-nums">≈ {num(days)} роб. днів</span>
                </p>
              </div>
            )}
          </Tile>
        </div>
      </div>
    </section>
  );
}

/** Відгуки: тексти — у content.ts. */
export function Reviews() {
  return (
    <section
      id="reviews"
      aria-labelledby="reviews-title"
      className="scroll-mt-20 bg-gradient-to-b from-lp-bg to-lp-bg-2"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-16 lg:py-24">
        <Heading id="reviews-title" kicker="Відгуки" title="Що кажуть ті, хто вже планує" />
        <ul className="grid gap-5 md:grid-cols-3">
          {REVIEWS.map((r, i) => (
            <li key={r.name}>
              <Reveal delay={i * 90} className="h-full">
                <figure className={`flex h-full flex-col rounded-lp-lg p-6 ${glass}`}>
                  <Quote size={28} className="text-lp-accent/40" aria-hidden />
                  <blockquote className="mt-3 flex-1 text-[16px] leading-relaxed text-lp-heading">
                    {r.text}
                  </blockquote>
                  <figcaption className="mt-6 flex items-center gap-3">
                    <span
                      aria-hidden
                      className="grid size-11 place-items-center rounded-full bg-lp-accent text-[16px] font-bold text-white"
                    >
                      {r.name[0]}
                    </span>
                    <span>
                      <span className="block font-semibold text-lp-heading">{r.name}</span>
                      <span className="block text-[13px] text-lp-text">{r.role}</span>
                    </span>
                  </figcaption>
                </figure>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Останній заклик: почати проєкт або переглянути шаблони. */
export function FinalCta({
  signedIn,
  onNavigate,
}: {
  signedIn: boolean | null;
  onNavigate: (id: SectionId) => void;
}) {
  return (
    <section aria-labelledby="cta-title" className="bg-lp-bg-2">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-8 pb-16 lg:pb-24">
        <Reveal>
          <div className="relative isolate overflow-hidden rounded-lp-lg bg-gradient-to-br from-lp-accent to-lp-heading px-6 py-12 sm:px-12 lg:py-16 shadow-lp">
            <span aria-hidden className="absolute -right-20 -top-24 -z-10 size-[360px] rounded-full bg-white/10 blur-2xl" />
            <span aria-hidden className="absolute -bottom-32 left-1/3 -z-10 size-[300px] rounded-full bg-lp-accent/60 blur-3xl" />
            <img
              src={PREVIEW.plan.src}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute -right-10 top-1/2 -z-10 hidden w-[420px] -translate-y-1/2 rotate-6 rounded-lp opacity-25 lg:block"
            />
            <div className="max-w-[620px]">
              <h2
                id="cta-title"
                className="font-display text-[28px] sm:text-[40px] font-extrabold leading-tight tracking-tight text-white text-balance"
              >
                Почніть планувати свій простір уже сьогодні
              </h2>
              <p className="mt-4 text-[16px] sm:text-[18px] leading-relaxed text-white/85">
                Створіть перший проєкт за кілька хвилин — із готового шаблону чи з порожньої
                кімнати.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <StartLink signedIn={signedIn} light />
                <button
                  type="button"
                  onClick={() => onNavigate("templates")}
                  className="group inline-flex h-14 items-center gap-2 rounded-full border border-white/40 px-6 text-[16px] font-semibold text-white transition hover:bg-white/10"
                >
                  Переглянути шаблони
                  <ArrowRight
                    size={18}
                    aria-hidden
                    className="transition-transform group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0"
                  />
                </button>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function Footer({ onNavigate }: { onNavigate: (id: SectionId) => void }) {
  return (
    <footer className="border-t border-lp-line bg-white">
      <div className="max-w-[1200px] mx-auto flex flex-col gap-6 px-4 py-8 sm:px-8 md:flex-row md:items-center md:justify-between">
        <button
          type="button"
          onClick={() => onNavigate("top")}
          className="inline-flex items-center gap-2 font-display text-[18px] font-bold text-lp-heading"
        >
          <Box size={24} className="text-lp-accent" aria-hidden />
          RoomPlan AI
        </button>
        <nav aria-label="Нижнє меню" className="flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
          {NAV.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onNavigate(n.id)}
              className="text-lp-text hover:text-lp-accent"
            >
              {n.label}
            </button>
          ))}
          <Link to="/help" className="text-lp-text hover:text-lp-accent">
            Довідка
          </Link>
        </nav>
      </div>
      <p className="max-w-[1200px] mx-auto px-4 pb-8 text-[13px] text-lp-text/80 sm:px-8">
        © {new Date().getFullYear()} RoomPlan AI — дипломний проєкт. Розрахунки орієнтовні.
      </p>
    </footer>
  );
}
