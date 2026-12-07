import { useRef, useState } from "react";
import { Move, Ruler, Trash2, Upload } from "lucide-react";
import { beginAction, endAction } from "../store/history";
import { useRoomStore } from "../store/roomStore";
import { Button } from "../ui";
import { boundsOf } from "./polygon";
import { OPACITY, placeUnderlay, readPlanFile } from "./underlay";

/** Підкладка поточного поверху: завантажити план, задати масштаб, сумістити. */
export default function UnderlaySection() {
  const underlay = useRoomStore((s) =>
    s.underlays.find((u) => u.floor === s.activeFloorId),
  );
  const tool = useRoomStore((s) => s.tool);
  const setTool = useRoomStore((s) => s.setTool);
  const setUnderlay = useRoomStore((s) => s.setUnderlay);
  const patchUnderlay = useRoomStore((s) => s.patchUnderlay);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const img = await readPlanFile(file);
      const s = useRoomStore.getState();
      const b = boundsOf(s.rooms.flatMap((r) => r.points));
      beginAction();
      setUnderlay(placeUnderlay(s.activeFloorId, img.src, img, { x: b.cx, y: b.cy }));
      endAction();
      // Відразу просимо задати масштаб: без нього план не збігається з кресленням.
      setTool("calibrate");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося прочитати файл");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void load(file);
        }}
      />
      {!underlay ? (
        <>
          <Button className="w-full" disabled={busy} onClick={() => input.current?.click()}>
            <Upload size={16} /> {busy ? "Читаємо файл…" : "Завантажити план (фото чи PDF)"}
          </Button>
          <p className="mt-2 text-[12px] text-ink-2">
            План від забудовника чи з техпаспорта ляже під креслення. Задайте
            масштаб за відомим розміром і обведіть стіни інструментом «Малювати стіни».
          </p>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={tool === "calibrate" ? "primary" : "outline"}
              onClick={() => setTool(tool === "calibrate" ? "select" : "calibrate")}
            >
              <Ruler size={16} /> Масштаб
            </Button>
            <Button
              variant={tool === "underlay" ? "primary" : "outline"}
              onClick={() => setTool(tool === "underlay" ? "select" : "underlay")}
            >
              <Move size={16} /> Сумістити
            </Button>
          </div>
          <label className="mt-3 block text-[12px] text-ink-2">
            Прозорість: {Math.round((1 - underlay.opacity) * 100)} %
            <input
              type="range"
              className="mt-1 w-full accent-accent"
              min={OPACITY.min}
              max={OPACITY.max}
              step={0.05}
              value={underlay.opacity}
              onPointerDown={beginAction}
              onPointerUp={endAction}
              onChange={(e) => patchUnderlay({ opacity: Number(e.target.value) })}
            />
          </label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button disabled={busy} onClick={() => input.current?.click()}>
              <Upload size={16} /> Інший файл
            </Button>
            <Button
              onClick={() => {
                beginAction();
                setUnderlay(null);
                endAction();
                if (tool === "calibrate" || tool === "underlay") setTool("select");
              }}
            >
              <Trash2 size={16} /> Прибрати
            </Button>
          </div>
        </>
      )}
      {error && <p className="mt-2 text-[12px] text-danger">{error}</p>}
    </>
  );
}
