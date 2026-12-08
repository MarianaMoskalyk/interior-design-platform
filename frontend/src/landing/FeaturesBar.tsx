import { FEATURES } from "./content";

/** Вертикальний роздільник ліворуч: на початку кожного рядка його немає. */
const divider = (i: number) =>
  [
    i % 2 ? "border-l" : "border-l-0",
    i % 3 ? "md:border-l" : "md:border-l-0",
    i ? "lg:border-l" : "lg:border-l-0",
  ].join(" ");

/** Шість переваг у скляній картці: 2 колонки на телефоні, 3 на планшеті, 6 на ПК. */
export default function FeaturesBar() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="scroll-mt-24 rounded-lp-lg bg-white/65 backdrop-blur-xl border border-white/80 shadow-lp motion-safe:animate-rise [animation-delay:450ms]"
    >
      <h2 id="features-title" className="sr-only">
        Можливості
      </h2>
      <ul className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 py-3">
        {FEATURES.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className={`border-lp-line ${divider(i)}`}>
            <div className="group h-full mx-2 my-1 px-3 py-4 rounded-lp-sm text-center transition duration-200 hover:bg-white/80 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0">
              <Icon
                size={28}
                strokeWidth={1.7}
                aria-hidden
                className="mx-auto mb-2.5 text-lp-accent transition-transform duration-200 group-hover:scale-110 motion-reduce:group-hover:scale-100"
              />
              <h3 className="font-display text-[15px] font-bold text-lp-heading">{title}</h3>
              <p className="mt-1 text-[13px] leading-snug text-lp-text">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
