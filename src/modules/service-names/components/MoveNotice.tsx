/** Says what moved where and offers to undo it; leaves by itself unless it is in use. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Loader2, Undo2, X } from "lucide-react";

const VISIBLE_MS = 10_000;

interface Props {
  text: string;
  undoing: boolean;
  onUndo: () => void;
  onClose: () => void;
}

export function MoveNotice({ text, undoing, onUndo, onClose }: Props) {
  const { t } = useTranslation();
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (held || undoing) return;
    const timer = window.setTimeout(onClose, VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [held, undoing, onClose]);

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-40 flex justify-center">
      <div
        role="status"
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={(event) => setHeld(event.currentTarget.contains(document.activeElement))}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        className="animate-in fade-in-0 slide-in-from-bottom-2 pointer-events-auto flex max-w-xl items-center gap-3 rounded-[var(--radius-md)] bg-[var(--color-ink-body)] py-2 ps-4 pe-2 text-sm font-semibold text-white shadow-[var(--shadow-3)] motion-reduce:animate-none"
      >
        <CheckCircle2 aria-hidden className="size-5 shrink-0" />
        <p className="min-w-0 break-words">{text}</p>
        <button
          type="button"
          onClick={onUndo}
          disabled={undoing}
          className="flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] px-3 font-bold text-[var(--color-brand-300)] hover:bg-white/10"
        >
          {undoing ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : (
            <Undo2 aria-hidden className="size-4" />
          )}
          {t(undoing ? "serviceNames.move.undoing" : "serviceNames.move.undo")}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={undoing}
          aria-label={t("serviceNames.move.close")}
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/70 hover:bg-white/10"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
