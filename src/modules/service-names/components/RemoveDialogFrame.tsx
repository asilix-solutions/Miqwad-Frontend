/** Frame shared by the two delete dialogs: icon, title, scrolling body and the action bar. */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Trash2, TriangleAlert } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@shared/lib/utils";
import { useReturnFocus } from "../hooks/useReturnFocus";
import { PAGE_HEADING_ID } from "./NameDialogShell";

interface Props {
  title: string;
  description: string;
  /** Explains why nothing can be deleted, instead of asking to delete. */
  blocked: boolean;
  /** A delete is running: the dialog stays until it ends. */
  busy: boolean;
  actions: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

export function RemoveDialogFrame({
  title,
  description,
  blocked,
  busy,
  actions,
  onClose,
  children,
}: Props) {
  const { i18n } = useTranslation();
  const returnFocus = useReturnFocus(PAGE_HEADING_ID);
  const Icon = blocked ? TriangleAlert : Trash2;
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        dir={i18n.dir()}
        showCloseButton={false}
        onCloseAutoFocus={returnFocus}
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-[var(--radius-xl)] border-[var(--color-divider)] bg-[var(--color-surface)] p-0 sm:max-w-[500px]"
      >
        <div className="min-h-0 space-y-4 overflow-y-auto p-6">
          <span
            className={cn(
              "flex size-12 items-center justify-center rounded-[var(--radius-sm)]",
              blocked
                ? "bg-[var(--color-warning-50)] text-[var(--color-warning-500)]"
                : "bg-[var(--color-danger-50)] text-[var(--color-danger-500)]",
            )}
          >
            <Icon aria-hidden className="size-5.5" />
          </span>
          <DialogHeader className="text-start sm:text-start">
            <DialogTitle className="leading-snug font-bold break-words">{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {children}
        </div>
        <div className="flex flex-wrap gap-3 border-t border-[var(--color-divider)] bg-[var(--color-surface-2)] px-6 py-4">
          {actions}
        </div>
      </DialogContent>
    </Dialog>
  );
}
