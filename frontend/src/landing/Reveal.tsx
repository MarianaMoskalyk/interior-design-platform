import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

/**
 * Плавна поява блоку, коли він доходить до екрана.
 * Без анімацій (prefers-reduced-motion) блок видно одразу.
 */
export default function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  /** Затримка, мс: картки в ряду з’являються одна за одною. */
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        // Блок, який перегорнули одним стрибком (якір у меню), теж показуємо.
        if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
        setShown(true);
        io.disconnect();
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition duration-700 ease-out motion-reduce:transition-none ${shown ? "" : "motion-safe:translate-y-6 motion-safe:opacity-0"} ${className}`}
    >
      {children}
    </div>
  );
}
