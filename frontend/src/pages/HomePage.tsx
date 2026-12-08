import { useEffect, useRef, useState } from "react";
import "@fontsource-variable/manrope";
import { useAuth } from "../store/auth";
import { NAV } from "../landing/content";
import type { SectionId } from "../landing/content";
import Header from "../landing/Header";
import Hero from "../landing/Hero";
import {
  DemoSection,
  FinalCta,
  Footer,
  HowItWorks,
  Reviews,
  Showcase,
} from "../landing/Sections";
import TemplatesCarousel from "../landing/TemplatesCarousel";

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

        <HowItWorks />
        <DemoSection />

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

        <Showcase />
        <Reviews />
        <FinalCta signedIn={signedIn} onNavigate={navigate} />
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}
