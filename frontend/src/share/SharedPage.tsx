import { useEffect, useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import SceneView from "../editor/SceneView";
import { num } from "../editor/format";
import { useRoomStore } from "../store/roomStore";
import { closeProject, openShared, useSync } from "../store/projectSync";
import { EstimateTables, Warning } from "../estimate/EstimateTables";
import { buildEstimate } from "../estimate/estimateList";
import { Button, Logo } from "../ui";

const ERRORS = {
  missing: {
    title: "Посилання не працює",
    text: "Можливо, власник закрив доступ або видалив проєкт.",
  },
  damaged: {
    title: "Дані проєкту пошкоджено",
    text: "Показати цей проєкт не вдалося.",
  },
  offline: {
    title: "Сервер недоступний",
    text: "Спробуйте ще раз трохи пізніше.",
  },
  failed: {
    title: "Не вдалося відкрити проєкт",
    text: "На сервері сталася помилка. Спробуйте ще раз.",
  },
};

/** Перегляд чужого проєкту за посиланням. */
export default function SharedPage() {
  const { token = "" } = useParams();
  const status = useSync((s) => s.load);
  const viewOnly = useSync((s) => s.viewOnly);
  useEffect(() => {
    void openShared(token);
    return closeProject;
  }, [token]);

  // До першого запиту стан може лишатися від редактора.
  if (!viewOnly || status === "loading")
    return (
      <p role="status" className="h-full grid place-items-center text-[14px]">
        Завантаження проєкту…
      </p>
    );
  if (status !== "ready") {
    const info = ERRORS[status];
    return (
      <main className="h-full grid place-items-center p-6 text-center">
        <div role="alert" className="max-w-md">
          <TriangleAlert size={36} className="mx-auto mb-3 text-danger" />
          <h1 className="mb-2 text-[18px] font-semibold">{info.title}</h1>
          <p className="mb-5 text-[14px] text-ink-2">{info.text}</p>
          <div className="flex justify-center items-center gap-4">
            {(status === "offline" || status === "failed") && (
              <Button variant="primary" onClick={() => void openShared(token)}>
                Спробувати ще раз
              </Button>
            )}
            <Link to="/" className="text-[14px] text-accent-strong underline">
              На головну
            </Link>
          </div>
        </div>
      </main>
    );
  }
  return <View />;
}

function View() {
  const projectName = useRoomStore((s) => s.projectName);
  const dimensions = useRoomStore((s) => s.dimensions);
  const objects = useRoomStore((s) => s.objects);
  const openings = useRoomStore((s) => s.openings);
  const surfaces = useRoomStore((s) => s.surfaces);
  const notice = useRoomStore((s) => s.notice);
  const estimate = useMemo(
    () =>
      buildEstimate({ projectName, dimensions, objects, openings, surfaces }),
    [projectName, dimensions, objects, openings, surfaces],
  );
  return (
    <div className="h-full overflow-y-auto bg-surface text-ink font-sans">
      <header className="border-b border-line">
        <div className="max-w-[1200px] mx-auto h-16 px-4 sm:px-8 flex items-center justify-between gap-3">
          <Link to="/" className="text-[16px] font-bold">
            <Logo />
          </Link>
          <span className="text-[13px] text-ink-2">Лише перегляд</span>
        </div>
      </header>
      <main className="max-w-[1200px] mx-auto px-4 sm:px-8 py-6">
        <h1 className="text-[26px] lg:text-[30px] font-bold leading-tight break-words">
          {projectName}
        </h1>
        <p className="mt-1 mb-4 text-[14px] text-ink-2">
          Кімната {num(dimensions.length)} × {num(dimensions.width)} м, висота{" "}
          {num(dimensions.height)} м
        </p>
        <div className="relative h-[55vh] min-h-72 overflow-hidden rounded-panel border border-line">
          <SceneView />
        </div>
        {notice && <Warning>{notice}</Warning>}
        {estimate.hasMissing && (
          <Warning>Не для всіх поверхонь вибрано матеріал.</Warning>
        )}
        {estimate.hasUnknownCost && (
          <Warning>Є матеріал без ціни, тому він не входить у суму.</Warning>
        )}
        <EstimateTables estimate={estimate} />
      </main>
    </div>
  );
}
