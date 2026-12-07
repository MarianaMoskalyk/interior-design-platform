import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Box,
  Calculator,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
import { Logo, Segmented } from "../ui";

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

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Box,
    title: "План і 3D разом",
    text: "Працюйте у браузері й перемикайтеся між планом згори та 3D.",
  },
  {
    icon: Calculator,
    title: "Розрахунок матеріалів",
    text: "Двері й вікна віднімаються від стін, а запас 10 % додається сам.",
  },
  {
    icon: Sparkles,
    title: "AI-порадник",
    text: "Запитайте про стиль, кольори чи розстановку саме вашої кімнати.",
  },
  {
    icon: Save,
    title: "Збережені проєкти",
    text: "Проєкти зберігаються у вашому акаунті, тож їх легко продовжити.",
  },
];

const PRIMARY =
  "inline-flex items-center justify-center gap-2.5 rounded-control bg-accent-strong text-white font-semibold whitespace-nowrap transition hover:brightness-110";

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
  const isAdmin = useAuth((s) => s.user?.role === "admin");
  const signedIn = status === "user";

  const start = (className: string) =>
    signedIn ? (
      <Link to="/dashboard" className={`${PRIMARY} ${className}`}>
        До моїх проєктів <ArrowRight size={18} />
      </Link>
    ) : (
      <Link
        to="/login"
        state={{ mode: "register" }}
        className={`${PRIMARY} ${className}`}
      >
        Створити проєкт <ArrowRight size={18} />
      </Link>
    );

  return (
    <div className="h-full overflow-y-auto bg-surface text-ink font-sans">
      <header className="sticky top-0 z-10 border-b border-line bg-surface">
        <div className="max-w-[1200px] mx-auto h-16 px-4 sm:px-8 flex items-center gap-2 sm:gap-3">
          <Link to="/" className="mr-auto text-[16px] sm:text-[17px] font-bold">
            <Logo />
          </Link>
          {signedIn ? (
            <>
              {isAdmin && (
                <Link
                  to="/admin"
                  aria-label="Адмін-панель"
                  className="h-10 px-3 flex items-center gap-2 rounded-control text-[14px] text-ink-2 hover:bg-canvas"
                >
                  <ShieldCheck size={18} />
                  <span className="hidden sm:inline">Адмін-панель</span>
                </Link>
              )}
              <Link
                to="/dashboard"
                className="h-10 px-4 flex items-center rounded-control border border-line text-[14px] font-medium hover:border-accent-line hover:bg-accent-soft"
              >
                Мої проєкти
              </Link>
            </>
          ) : (
            // Поки невідомо, чи є вхід, кнопку ховаємо, щоб вона не блимала.
            <span className={status === "loading" ? "invisible" : "flex gap-2"}>
              <Link
                to="/login"
                state={{ mode: "login" }}
                className="h-10 px-4 flex items-center rounded-control border border-line text-[14px] font-medium hover:border-accent-line hover:bg-accent-soft"
              >
                Увійти
              </Link>
            </span>
          )}
        </div>
      </header>

      <main>
        <section className="bg-canvas">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-10 lg:py-16 grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-14 items-center">
            <div>
              <h1 className="text-[34px] sm:text-[44px] lg:text-[50px] font-bold leading-[1.12] tracking-tight text-balance">
                Спроєктуйте кімнату й дізнайтеся ціну ремонту
              </h1>
              <p className="mt-5 max-w-[480px] text-[16px] sm:text-[17px] leading-relaxed text-ink-2">
                Розставте меблі у 3D, виберіть матеріали — і одразу побачите,
                скільки їх купити та скільки це коштує.
              </p>
              {start("mt-7 h-12 px-6 text-[15px] w-full sm:w-auto")}
            </div>
            <Demo />
          </div>
        </section>

        <section className="max-w-[1200px] mx-auto px-4 sm:px-8 py-12 lg:py-16">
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

        <section className="max-w-[1200px] mx-auto px-4 sm:px-8 pb-12 lg:pb-16">
          <h2 className="mb-6 text-[24px] sm:text-[28px] font-bold">
            Що є в редакторі
          </h2>
          <ul className="grid gap-x-12 md:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="py-5 flex gap-4 border-t border-line">
                <Icon size={24} className="shrink-0 mt-0.5 text-accent" />
                <div>
                  <h3 className="mb-1 text-[16px] font-semibold">{title}</h3>
                  <p className="text-[15px] leading-relaxed text-ink-2">
                    {text}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-accent-soft">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <h2 className="text-[22px] sm:text-[26px] font-bold">
              Почніть із порожньої кімнати або готового шаблону
            </h2>
            {start("h-12 px-6 text-[15px] shrink-0")}
          </div>
        </section>
      </main>

      <footer className="max-w-[1200px] mx-auto px-4 sm:px-8 py-6 flex flex-wrap justify-between gap-x-6 gap-y-2 text-[13px] text-ink-2">
        <span>RoomPlan AI — дипломний проєкт. Розрахунки орієнтовні.</span>
        <Link to="/help" className="text-accent-strong underline">
          Довідка
        </Link>
      </footer>
    </div>
  );
}
