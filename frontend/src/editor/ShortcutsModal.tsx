import { Modal } from "../ui";
import { SHORTCUTS } from "./shortcuts";

export default function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Гарячі клавіші" onClose={onClose}>
      <dl className="text-[13px]">
        {SHORTCUTS.map(([keys, action]) => (
          <div
            key={keys}
            className="py-1.5 flex items-center justify-between gap-4 border-t border-line first:border-0"
          >
            <dt className="text-ink-2">{action}</dt>
            <dd className="font-medium whitespace-nowrap">{keys}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
