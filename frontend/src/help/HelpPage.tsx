import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { SHORTCUTS } from "../editor/shortcuts";
import { useAuth } from "../store/auth";
import { Logo } from "../ui";
import { FAQ, SECTIONS } from "./content";

const CONTENTS = [
  ...SECTIONS.map(({ id, title }) => ({ id, title })),
  { id: "keys", title: "Гарячі клавіші" },
  { id: "faq", title: "Часті запитання" },
];

/** Звичайний якір не підходить: частина адреси після # зайнята маршрутом. */
function goTo(id: string) {
  const el = document.getElementById(`help-${id}`);
  el?.scrollIntoView();
  el?.focus({ preventScroll: true });
}

function Title({ id, text }: { id: string; text: string }) {
  return (
    <h2
      id={`help-${id}`}
      tabIndex={-1}
      className="mb-4 scroll-mt-20 text-[20px] sm:text-[22px] font-bold outline-none"
    >
      {text}
    </h2>
  );
}

export default function HelpPage() {
  const signedIn = useAuth((s) => s.status === "user");
  return (
    <div className="h-full overflow-y-auto bg-surface text-ink font-sans">
      <header className="sticky top-0 z-10 border-b border-line bg-surface">
        <div className="max-w-[1100px] mx-auto h-16 px-4 sm:px-8 flex items-center justify-between">
          <Link to="/" className="text-[16px] sm:text-[17px] font-bold">
            <Logo />
          </Link>
          <Link
            to={signedIn ? "/dashboard" : "/login"}
            className="h-10 px-4 flex items-center rounded-control border border-line text-[14px] font-medium hover:border-accent-line hover:bg-accent-soft"
          >
            {signedIn ? "Мої проєкти" : "Увійти"}
          </Link>
        </div>
      </header>

      <div className="max-w-[1100px] mx-auto px-4 sm:px-8 py-8 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
        <nav
          aria-label="Зміст довідки"
          className="mb-8 lg:mb-0 lg:sticky lg:top-24 lg:self-start"
        >
          <ul className="flex flex-wrap gap-x-1 lg:block">
            {CONTENTS.map(({ id, title }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => goTo(id)}
                  className="px-3 py-2 w-full rounded-control text-left text-[14px] text-ink-2 hover:bg-accent-soft hover:text-accent-strong"
                >
                  {title}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="max-w-[680px]">
          <h1 className="mb-8 text-[30px] sm:text-[36px] font-bold leading-tight">
            Довідка
          </h1>

          {SECTIONS.map((s) => (
            <section key={s.id} className="mb-12">
              <Title id={s.id} text={s.title} />
              {s.steps && (
                <ol className="pl-6 list-decimal space-y-2 text-[15px] leading-relaxed marker:font-semibold marker:text-accent-strong">
                  {s.steps.map((t) => (
                    <li key={t} className="pl-1">
                      {t}
                    </li>
                  ))}
                </ol>
              )}
              {s.notes && (
                <ul
                  className={`pl-6 list-disc space-y-2 text-[15px] leading-relaxed marker:text-ink-3 ${
                    s.steps ? "mt-4 text-ink-2" : ""
                  }`}
                >
                  {s.notes.map((t) => (
                    <li key={t} className="pl-1">
                      {t}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <section className="mb-12">
            <Title id="keys" text="Гарячі клавіші" />
            <dl className="text-[15px]">
              {SHORTCUTS.map(([keys, action]) => (
                <div
                  key={keys}
                  className="py-2.5 flex items-baseline justify-between gap-4 border-t border-line"
                >
                  <dt className="text-ink-2">{action}</dt>
                  <dd className="font-medium text-right">{keys}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <Title id="faq" text="Часті запитання" />
            {FAQ.map(({ question, answer }) => (
              <details key={question} className="group border-t border-line">
                <summary className="py-3.5 flex items-center justify-between gap-4 cursor-pointer list-none text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                  {question}
                  <ChevronDown
                    size={18}
                    className="shrink-0 text-ink-3 group-open:rotate-180"
                  />
                </summary>
                <p className="pb-4 pr-8 text-[15px] leading-relaxed text-ink-2">
                  {answer}
                </p>
              </details>
            ))}
          </section>
        </main>
      </div>
    </div>
  );
}
