import { useEffect, useMemo, useRef, useState } from "react";
import { Check, LoaderCircle, ShoppingCart } from "lucide-react";
import { api } from "../api/client";
import { uah2 } from "../editor/format";
import { noteAuthError } from "../store/auth";
import type { EstimateList } from "./estimateList";
import { pruned, shoppingRows, shoppingTotals, withEntry } from "./shopping";
import type { Shopping, ShoppingKind, ShoppingRow } from "./shopping";

const GROUPS: { kind: ShoppingKind; title: string }[] = [
  { kind: "material", title: "Матеріали" },
  { kind: "item", title: "Меблі та техніка" },
  { kind: "opening", title: "Двері та вікна" },
];

const SAVE_DELAY = 600;

/** «1 позиція», «3 позиції», «7 позицій». */
function positions(n: number) {
  const ten = n % 10;
  const hundred = n % 100;
  const word =
    ten === 1 && hundred !== 11
      ? "позиція"
      : ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)
        ? "позиції"
        : "позицій";
  return `${n} ${word}`;
}
const cx = (...parts: (string | false | undefined)[]) =>
  parts.filter(Boolean).join(" ");
type Status = "idle" | "saving" | "saved" | "error";

const show = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

/** Поле грошей: записує після Enter чи виходу; порожнє — без ціни. */
function MoneyInput({
  label,
  value,
  onCommit,
  className,
  placeholder = "ціна",
}: {
  placeholder?: string;
  label: string;
  value: number | null;
  onCommit: (v: number | null) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = (draft ?? "").trim().replace(/\s/g, "").replace(",", ".");
  const parsed = text === "" ? null : /^\d+(\.\d{1,2})?$/.test(text) ? Number(text) : NaN;
  const bad = draft !== null && (Number.isNaN(parsed) || (parsed ?? 0) > 100_000_000);
  const commit = () => {
    if (draft !== null && !bad && parsed !== value) onCommit(parsed);
    setDraft(null);
  };
  return (
    <span
      className={cx(
        "h-9 inline-flex items-center rounded-control border bg-surface px-2.5 focus-within:border-accent",
        bad ? "border-danger" : "border-line",
        className,
      )}
    >
      <input
        aria-label={label}
        aria-invalid={bad}
        inputMode="decimal"
        placeholder={placeholder}
        value={draft ?? show(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setDraft(null);
        }}
        className="w-full min-w-0 bg-transparent text-right text-[13px] tabular-nums outline-none"
      />
      <span className="pl-1 text-[12px] text-ink-3">грн</span>
    </span>
  );
}

/** Список покупок із позначками «куплено» і бюджет проєкту; для іншого проєкту — новий key. */
export function ShoppingSection({
  projectId,
  estimate,
  initial,
}: {
  projectId: string;
  estimate: EstimateList;
  initial: Shopping;
}) {
  const [shopping, setShopping] = useState(initial);
  const [status, setStatus] = useState<Status>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rows = useMemo(() => shoppingRows(estimate, shopping), [estimate, shopping]);
  const totals = shoppingTotals(rows, shopping.budget);

  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (next: Shopping) => {
    const clean = pruned(next, rows);
    setShopping(clean);
    setStatus("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api<Shopping>(`/projects/${encodeURIComponent(projectId)}/shopping`, "PUT", clean).then(
        () => setStatus("saved"),
        (e: unknown) => {
          noteAuthError(e);
          setStatus("error");
        },
      );
    }, SAVE_DELAY);
  };
  const set = (r: ShoppingRow, patch: Partial<{ price: number | null; bought: boolean }>) =>
    change(withEntry(shopping, r.key, patch));

  const share = totals.planned > 0 ? Math.min(1, totals.bought / totals.planned) : 0;
  const limit = totals.budget;
  const over = totals.over !== null && totals.over > 0;

  return (
    <section className="print:hidden">
      <div className="mt-10 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="mr-auto flex items-center gap-2 text-[17px] font-semibold">
          <ShoppingCart size={19} className="text-accent" /> Список покупок і бюджет
        </h2>
        <span role="status" className="flex items-center gap-1.5 text-[12px] text-ink-2">
          {status === "saving" && (
            <>
              <LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" /> Зберігаємо…
            </>
          )}
          {status === "saved" && (
            <>
              <Check size={14} className="text-success" /> Збережено
            </>
          )}
          {status === "error" && <span className="text-danger">Не вдалося зберегти, змініть ще раз</span>}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,240px)_1fr] items-start">
        <label className="block">
          <span className="block mb-1 text-[12px] text-ink-2">Бюджет на ремонт</span>
          <MoneyInput
            label="Бюджет на ремонт"
            value={shopping.budget}
            placeholder="сума"
            onCommit={(budget) => change({ ...shopping, budget })}
            className="w-full"
          />
        </label>
        <div className="p-3 rounded-panel border border-line bg-canvas">
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] tabular-nums">
            <span>
              Заплановано: <b>{uah2(totals.planned)}</b>
            </span>
            <span>
              Куплено: <b className="text-success">{uah2(totals.bought)}</b>
            </span>
            <span>
              Лишилось купити: <b>{uah2(totals.left)}</b>
            </span>
          </div>
          <div
            className="mt-2 h-2 rounded-full bg-line overflow-hidden"
            role="progressbar"
            aria-label="Куплено від запланованого"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(share * 100)}
          >
            <div className="h-full bg-success" style={{ width: `${share * 100}%` }} />
          </div>
          {limit !== null && (
            <p className={cx("mt-2 text-[13px]", over ? "text-danger font-medium" : "text-ink-2")}>
              {over
                ? `Перевищення бюджету на ${uah2(totals.over!)}`
                : `У межах бюджету, запас ${uah2(-(totals.over ?? 0))}`}
            </p>
          )}
          {totals.unknown > 0 && (
            <p className="mt-1 text-[12px] text-ink-2">
              Без ціни: {positions(totals.unknown)}, вони не входять у суму.
            </p>
          )}
        </div>
      </div>

      {GROUPS.map(({ kind, title }) => {
        const list = rows.filter((r) => r.kind === kind);
        if (!list.length) return null;
        return (
          <div key={kind} className="mt-5">
            <h3 className="mb-2 text-[14px] font-semibold">{title}</h3>
            <ul className="rounded-panel border border-line divide-y divide-line">
              {list.map((r) => (
                <li key={r.key} className="px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <label className="mr-auto min-w-[200px] flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={r.bought}
                      onChange={(e) => set(r, { bought: e.target.checked })}
                      className="size-4 accent-accent"
                    />
                    <span className={cx("text-[14px]", r.bought && "line-through text-ink-2")}>
                      {r.title}
                      <span className="block text-[12px] text-ink-2 no-underline">
                        {r.detail} · {r.amount}
                      </span>
                    </span>
                  </label>
                  {r.editable && (
                    <MoneyInput
                      label={`Ціна за штуку: ${r.title}`}
                      value={r.price}
                      onCommit={(price) => set(r, { price })}
                      className="w-[130px]"
                    />
                  )}
                  <span className="w-[120px] text-right text-[14px] tabular-nums whitespace-nowrap">
                    {r.cost === null ? <span className="text-ink-3">—</span> : uah2(r.cost)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
