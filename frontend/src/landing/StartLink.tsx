import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

/**
 * «Почати планування»: після входу — /planner (новий проєкт у редакторі),
 * гостя спершу ведемо на реєстрацію, а потім туди ж.
 */
export default function StartLink({
  signedIn,
  size = "lg",
  light = false,
}: {
  signedIn: boolean | null;
  size?: "sm" | "lg";
  /** Біла кнопка для темного фону. */
  light?: boolean;
}) {
  const box =
    size === "lg" ? "h-14 px-7 text-[16px] gap-3" : "h-11 px-5 text-[14px] gap-2";
  return (
    <Link
      to={signedIn ? "/planner" : "/login"}
      state={signedIn ? undefined : { mode: "register", from: "/planner" }}
      className={`group inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap shadow-lp-sm transition duration-200 ${light ? "bg-white text-lp-heading hover:bg-lp-bg" : "bg-lp-accent text-white hover:bg-lp-accent-strong"} hover:-translate-y-0.5 hover:shadow-lp motion-reduce:hover:translate-y-0 ${box}`}
    >
      Почати планування
      <ArrowRight
        size={size === "lg" ? 20 : 17}
        aria-hidden
        className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0"
      />
    </Link>
  );
}
