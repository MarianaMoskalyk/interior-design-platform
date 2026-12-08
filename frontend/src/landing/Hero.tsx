import { lazy, Suspense, useState } from "react";
import { Play, Sparkles } from "lucide-react";
import { HERO_PHOTO } from "./content";
import FeaturesBar from "./FeaturesBar";
import PlanPreview from "./PlanPreview";
import StartLink from "./StartLink";

const VideoModal = lazy(() => import("./VideoModal"));

/** Поява з невеликою затримкою: елементи hero виходять один за одним. */
const rise = (ms: number) => ({ animationDelay: `${ms}ms` });

export default function Hero({ signedIn }: { signedIn: boolean | null }) {
  const [video, setVideo] = useState(false);

  return (
    <section
      id="top"
      aria-labelledby="hero-title"
      className="relative isolate -mt-[72px] pt-[72px] overflow-hidden bg-gradient-to-b from-lp-bg to-lp-bg-2"
    >
      {/* Фото на всю ширину; легка пелена лише під текстом, щоб він лишався контрастним. */}
      <img
        src={HERO_PHOTO.src}
        width={HERO_PHOTO.width}
        height={HERO_PHOTO.height}
        alt="Світла вітальня з білим кутовим диваном, мармуровим столиком і синіми подушками"
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 -z-20 w-full h-full object-cover object-[72%_center] opacity-80 lg:opacity-100"
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-b from-lp-bg from-10% via-lp-bg/75 via-45% to-lp-bg/20 lg:bg-gradient-to-r lg:from-lp-bg/35 lg:from-0% lg:via-lp-bg/50 lg:via-30% lg:to-transparent lg:to-55%"
      />

      <div className="max-w-[1240px] mx-auto px-4 sm:px-8 pt-8 lg:pt-14 pb-8 lg:pb-12">
        <div className="grid gap-12 lg:gap-8 lg:grid-cols-[1fr_1.05fr] items-center">
          <div className="max-w-[620px]">
            <p
              className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-white/70 backdrop-blur border border-white text-[14px] font-medium text-lp-heading shadow-lp-sm motion-safe:animate-rise"
              style={rise(0)}
            >
              <Sparkles size={17} aria-hidden className="text-lp-accent" />
              Створи простір своєї мрії
            </p>
            <h1
              id="hero-title"
              className="mt-6 font-display text-[38px] sm:text-[52px] lg:text-[58px] font-extrabold leading-[1.05] tracking-[-0.02em] text-lp-heading text-balance motion-safe:animate-rise"
              style={rise(90)}
            >
              Плануйте ідеальний інтер’єр з{" "}
              <span className="text-lp-accent">RoomPlan&nbsp;AI</span>
            </h1>
            <p
              className="mt-6 max-w-[500px] text-[17px] sm:text-[19px] leading-relaxed text-lp-text motion-safe:animate-rise"
              style={rise(180)}
            >
              Створюйте 2D та 3D плани, обирайте матеріали, розраховуйте кошторис і графік
              ремонту.
            </p>
            <div
              className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4 motion-safe:animate-rise"
              style={rise(270)}
            >
              <StartLink signedIn={signedIn} />
              <button
                type="button"
                onClick={() => setVideo(true)}
                className="group inline-flex items-center gap-3 rounded-full pr-2 text-[16px] font-semibold text-lp-heading"
              >
                <span className="size-14 grid place-items-center rounded-full border-2 border-lp-accent/60 bg-white/60 backdrop-blur transition duration-200 group-hover:bg-lp-accent group-hover:border-lp-accent group-hover:scale-105 motion-reduce:group-hover:scale-100">
                  <Play
                    size={20}
                    aria-hidden
                    className="ml-0.5 fill-lp-accent text-lp-accent transition-colors group-hover:fill-white group-hover:text-white"
                  />
                </span>
                Дивитись відео
              </button>
            </div>
          </div>
          <div className="motion-safe:animate-rise pt-6" style={rise(360)}>
            <PlanPreview />
          </div>
        </div>

        <div className="mt-12 lg:mt-16">
          <FeaturesBar />
        </div>
      </div>

      {video && (
        <Suspense fallback={null}>
          <VideoModal onClose={() => setVideo(false)} />
        </Suspense>
      )}
    </section>
  );
}
