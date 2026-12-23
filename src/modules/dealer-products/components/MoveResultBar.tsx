/** Says what just moved and offers to undo it; leaves by itself unless it is in use. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Service } from "@modules/services/service.types";
import type { ProductScope } from "../lib/productBoard";

const VISIBLE_MS = 10_000;

interface Props {
  moved: Service[];
  target: ProductScope;
  undoing: boolean;
  onUndo: () => void;
  onClose: () => void;
}

export function MoveResultBar({ moved, target, undoing, onUndo, onClose }: Props) {
  const { t } = useTranslation();
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (held || undoing) return;
    const timer = window.setTimeout(onClose, VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [held, undoing, onClose]);

  const toDealer = target === "dealer";
  return (
    <div
      role="status"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="animate-in fade-in-0 slide-in-from-bottom-2 fixed inset-x-4 bottom-4 z-40 flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-3 shadow-[var(--shadow-3)] motion-reduce:animate-none sm:start-auto sm:end-6 sm:w-[440px]"
    >
      <CheckCircle2 aria-hidden className="size-5 shrink-0 text-[var(--color-success-500)]" />
      <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold break-words">
        {moved.length === 1
          ? t(
              toDealer ? "dealerProducts.result.oneToDealer" : "dealerProducts.result.oneToGeneral",
              {
                name: moved[0].name,
              },
            )
          : t(
              toDealer
                ? "dealerProducts.result.manyToDealer"
                : "dealerProducts.result.manyToGeneral",
              { count: moved.length },
            )}
      </p>
      <Button type="button" size="sm" variant="outline" onClick={onUndo} loading={undoing}>
        {!undoing && <Undo2 aria-hidden />}
        {t(undoing ? "dealerProducts.result.undoing" : "dealerProducts.result.undo")}
      </Button>
      <button
        type="button"
        onClick={onClose}
        disabled={undoing}
        aria-label={t("dealerProducts.result.close")}
        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-surface-2)] disabled:opacity-50"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
