import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Modal } from "../ui";
import { DEMO_VIDEO, PREVIEW } from "./content";

type State = "checking" | "ready" | "missing";

/** Відео з демонстрацією; поки файлу немає — коротке пояснення замість порожнього плеєра. */
export default function VideoModal({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<State>("checking");

  // Без файлу сервер віддає сторінку застосунку, тож дивимось на тип відповіді.
  useEffect(() => {
    let active = true;
    fetch(DEMO_VIDEO, { method: "HEAD" }).then(
      (r) => active && setState(r.ok && r.headers.get("content-type")?.startsWith("video/") ? "ready" : "missing"),
      () => active && setState("missing"),
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <Modal title="Як працює RoomPlan AI" onClose={onClose} wide>
      {state === "ready" ? (
        <video
          src={DEMO_VIDEO}
          poster={PREVIEW.room.src}
          controls
          autoPlay
          playsInline
          preload="metadata"
          onError={() => setState("missing")}
          className="w-full aspect-video rounded-panel bg-lp-bg object-contain"
        >
          Ваш браузер не показує відео.
        </video>
      ) : (
        <div className="aspect-video grid place-items-center rounded-panel bg-lp-bg p-6 text-center">
          {state === "checking" ? (
            <LoaderCircle
              size={28}
              aria-label="Завантаження"
              className="animate-spin text-lp-accent motion-reduce:animate-none"
            />
          ) : (
            <div>
              <img src={PREVIEW.room.src} alt="" className="mx-auto mb-4 w-44" />
              <p className="text-[16px] font-semibold text-lp-heading">Відео незабаром з'явиться</p>
              <p className="mt-1 text-[14px] text-lp-text">
                А поки що спробуйте самі: кімната з шаблону створюється за хвилину.
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
