import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "@fontsource-variable/manrope";
import { useAuth } from "../store/auth";
import { NAV } from "../landing/content";
import type { SectionId } from "../landing/content";
import Header from "../landing/Header";
import Hero from "../landing/Hero";
import StartLink from "../landing/StartLink";
import TemplatesCarousel from "../landing/TemplatesCarousel";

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

        <section
          id="templates"
          className="relative scroll-mt-20 overflow-hidden bg-gradient-to-b from-lp-bg to-lp-bg-2"
        >
          <div aria-hidden className="pointer-events-none absolute -left-32 top-10 size-[420px] rounded-full bg-lp-accent/15 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -right-24 bottom-0 size-[380px] rounded-full bg-white/70 blur-3xl" />
          <div className="relative max-w-[1200px] mx-auto px-4 sm:px-8 py-14 lg:py-20">
            <div className="mb-10 text-center">
              <h2 className="font-display text-[28px] sm:text-[36px] font-extrabold tracking-tight text-lp-heading">
                Почніть із шаблону
              </h2>
              <p className="mx-auto mt-3 max-w-[520px] text-[16px] leading-relaxed text-lp-text">
                Виберіть готову кімнату: площа, кількість і вартість матеріалів рахуються одразу.
              </p>
            </div>
            <TemplatesCarousel signedIn={signedIn} />
          </div>
        </section>

        <section className="bg-accent-soft">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <h2 className="text-[22px] sm:text-[26px] font-bold">
              Почніть із порожньої кімнати або готового шаблону
            </h2>
            <StartLink signedIn={signedIn} size="sm" />
          </div>
        </section>
      </main>

      <footer
        className="max-w-[1200px] mx-auto px-4 sm:px-8 py-6 flex flex-wrap justify-between gap-x-6 gap-y-2 text-[13px] text-ink-2"
      >
        <span>RoomPlan AI — дипломний проєкт. Розрахунки орієнтовні.</span>
        <Link to="/help" className="text-accent-strong underline">
          Довідка
        </Link>
      </footer>
    </div>
  );
}
