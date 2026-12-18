import { useEffect, useState } from "react";

/** Чи збігається медіазапит; оновлюється, коли змінюється розмір вікна. */
export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatches(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return matches;
}

/** Широкий екран редактора: обидві бічні панелі вміщаються поруч зі сценою. */
export const useWideEditor = () => useMediaQuery("(min-width: 1024px)");
