import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Columns2, LoaderCircle, Pencil } from "lucide-react";
import { ApiError, api } from "../api/client";
import type { ProjectDto } from "../api/projectData";
import { num, num2 } from "../editor/format";
import AppShell from "../projects/AppShell";
import RoomImage from "../projects/RoomImage";
import { toCard } from "../projects/projectList";
import type { ProjectCard } from "../projects/projectList";
import { useCreateProject } from "../projects/useCreateProject";
import { noteAuthError } from "../store/auth";
import { loadCatalog } from "../store/catalog";
import { baseName, compareProjects } from "./compare";
import type { MetricRow } from "./compare";

async function load() {
  const [dtos] = await Promise.all([api<ProjectDto[]>("/projects"), loadCatalog()]);
  return dtos.map(toCard).sort((a, b) => b.updatedAt - a.updatedAt);
}

const TH = "py-2.5 px-3 font-medium text-ink-2 text-left";
const TD = "py-2.5 px-3";

// Гроші й площа — з копійками, решта — цілі числа.
const fmt = (m: MetricRow, v: number) => (m.unit === "грн" || m.unit === "м²" ? num2(v) : num(v));
const value = (m: MetricRow, v: number) => `${fmt(m, v)}${m.unit ? ` ${m.unit}` : ""}`;

/** Різниця «на 1 200 грн менше» для кращого варіанта. */
function gap(m: MetricRow) {
  const d = Math.abs(m.a - m.b);
  return m.unit === "дн." ? `на ${num(d)} дн. швидше` : `на ${num2(d)} ${m.unit} дешевше`;
}

/** Порівняння двох варіантів: план, вартість, матеріали й меблі поруч. */
export default function ComparePage() {
  const { a, b } = useParams();
  const navigate = useNavigate();
  const [cards, setCards] = useState<ProjectCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showError = (e: unknown) => {
    noteAuthError(e);
    setError(e instanceof ApiError ? e.message : "Сталася помилка");
  };

  useEffect(() => {
    let active = true;
    load().then(
      (next) => active && setCards(next),
      (e: unknown) => active && showError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  const { busy, create } = useCreateProject(showError);
  const left = cards?.find((c) => c.id === a) ?? cards?.[0];
  // Без другого проєкту в адресі беремо інший варіант того самого проєкту.
  const others = cards?.filter((c) => c.id !== left?.id);
  const right =
    cards?.find((c) => c.id === b) ??
    others?.find((c) => left && baseName(c.name) === baseName(left.name)) ??
    others?.[0];
  const go = (x?: string, y?: string) =>
    navigate(`/compare/${encodeURIComponent(x ?? "")}/${encodeURIComponent(y ?? "")}`);

  const result = useMemo(
    () => (left?.scene && right?.scene ? compareProjects(left.scene, right.scene, left.stages, right.stages) : null),
    [left, right],
  );

  const picker = (label: string, card: ProjectCard | undefined, pick: (id: string) => void) => (
    <label className="block min-w-0">
      <span className="block mb-1 text-[12px] text-ink-2">{label}</span>
      <select
        value={card?.id ?? ""}
        onChange={(e) => pick(e.target.value)}
        className="w-full h-10 px-3 rounded-control border border-line bg-canvas text-[14px]"
      >
        {cards?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <AppShell
      active="projects"
      isFirst={cards?.length === 0}
      creating={busy}
      onCreate={create}
      onError={showError}
      search={null}
    >
      <h1 className="text-[26px] lg:text-[30px] font-bold leading-tight">Порівняння варіантів</h1>
      {error && (
        <p role="alert" className="mt-4 text-[14px] text-danger">
          {error}
        </p>
      )}
      {!cards && !error && (
        <p role="status" className="mt-6 flex items-center gap-3 text-[14px] text-ink-2">
          <LoaderCircle size={20} className="animate-spin text-accent motion-reduce:animate-none" />
          Завантаження…
        </p>
      )}
      {cards && cards.length < 2 && (
        <section className="mt-6 py-12 px-4 rounded-panel border border-line bg-canvas text-center">
          <Columns2 size={40} strokeWidth={1.6} className="mx-auto mb-3 text-accent" />
          <h2 className="text-[17px] font-semibold">Потрібно два проєкти</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            На сторінці «Проєкти» виберіть «Створити варіант», змініть його й порівняйте тут.
          </p>
        </section>
      )}
      {cards && cards.length >= 2 && left && right && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-6">
            {picker("Варіант A", left, (id) => go(id, right.id))}
            {picker("Варіант B", right, (id) => go(left.id, id))}
            {[left, right].map((c) => (
              <div key={c.id} className="min-w-0">
                {c.scene && (
                  <RoomImage
                    cacheKey={`${c.id}:${c.version}`}
                    scene={c.scene}
                    className="w-full aspect-[4/3] rounded-panel border border-line bg-canvas"
                  />
                )}
                <Link
                  to={`/projects/${encodeURIComponent(c.id)}`}
                  className="mt-2 h-9 px-3 inline-flex items-center gap-2 rounded-control border border-line text-[13px] font-medium hover:border-accent-line hover:bg-accent-soft"
                >
                  <Pencil size={15} /> Відкрити
                </Link>
              </div>
            ))}
          </div>

          {left.id === right.id && (
            <p className="mt-4 text-[14px] text-ink-2">Виберіть два різні проєкти.</p>
          )}
          {!result && (
            <p role="alert" className="mt-4 text-[14px] text-danger">
              Дані одного з проєктів пошкоджено, порівняти не вдалося.
            </p>
          )}
          {result && left.id !== right.id && (
            <>
              <h2 className="mt-8 mb-3 text-[17px] font-semibold">Головне</h2>
              <div className="overflow-x-auto rounded-panel border border-line">
                <table className="w-full text-[14px] tabular-nums">
                  <thead className="bg-canvas text-[13px]">
                    <tr>
                      <th className={TH}></th>
                      <th className={TH}>A</th>
                      <th className={TH}>B</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.metrics.map((m) => (
                      <tr key={m.label} className="border-t border-line">
                        <th className={`${TD} text-left font-medium`}>{m.label}</th>
                        {(["a", "b"] as const).map((side) => (
                          <td
                            key={side}
                            className={`${TD} ${m.better === side ? "text-success font-semibold" : ""}`}
                          >
                            {value(m, m[side])}
                            {m.better === side && (
                              <span className="block text-[12px] font-normal">{gap(m)}</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h2 className="mt-8 mb-3 text-[17px] font-semibold">Матеріали</h2>
              <div className="overflow-x-auto rounded-panel border border-line">
                <table className="w-full text-[14px]">
                  <tbody>
                    {result.materials.map((m) => (
                      <tr key={m.label} className={`border-t first:border-t-0 border-line ${m.same ? "text-ink-2" : ""}`}>
                        <th className={`${TD} text-left font-medium w-[28%]`}>{m.label}</th>
                        <td className={`${TD} ${m.same ? "" : "bg-accent-soft"}`}>{m.a}</td>
                        <td className={`${TD} ${m.same ? "" : "bg-accent-soft"}`}>{m.b}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[12px] text-ink-2">Виділено поверхні, де варіанти відрізняються.</p>

              <h2 className="mt-8 mb-3 text-[17px] font-semibold">Різні меблі та прорізи</h2>
              {result.items.length ? (
                <div className="overflow-x-auto rounded-panel border border-line">
                  <table className="w-full text-[14px] tabular-nums">
                    <thead className="bg-canvas text-[13px]">
                      <tr>
                        <th className={TH}>Назва</th>
                        <th className={TH}>A</th>
                        <th className={TH}>B</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.items.map(([name, x, y]) => (
                        <tr key={name} className="border-t border-line">
                          <th className={`${TD} text-left font-medium`}>{name}</th>
                          <td className={TD}>{x ? `${x} шт.` : "—"}</td>
                          <td className={TD}>{y ? `${y} шт.` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-[14px] text-ink-2">Меблі, двері й вікна однакові.</p>
              )}
            </>
          )}
        </>
      )}
    </AppShell>
  );
}
