/** Frame shared by the add and edit dialogs: header, scrolling body and the action bar. */
import type { FormEventHandler, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useReturnFocus } from "@modules/dealer-products/hooks/useReturnFocus";

/** The page heading: where focus goes when the control that opened a dialog is gone. */
export const PAGE_HEADING_ID = "service-names-heading";

export function FieldLabel({
  id,
  htmlFor,
  hint,
  required = false,
  children,
}: {
  id?: string;
  htmlFor?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const Tag = htmlFor ? "label" : "span";
  return (
    <div className="mb-2 text-sm">
      <Tag id={id} {...(htmlFor && { htmlFor })} className="font-bold">
        {children}
        {required && (
          <span aria-hidden className="ms-1 text-[var(--color-danger-500)]">
            *
          </span>
        )}
      </Tag>
      {hint && <span className="ms-1.5 text-xs text-[var(--color-muted)]">{hint}</span>}
    </div>
  );
}

interface Props {
  title: string;
  description: string;
  submitLabel: string;
  canSubmit: boolean;
  saving: boolean;
  /** Something was typed: a stray click outside must not throw it away. */
  dirty: boolean;
  /** Esc closes the open parent panel before the dialog. */
  pickerOpen: boolean;
  onPickerClose: () => void;
  onSubmit: FormEventHandler;
  onClose: () => void;
  children: ReactNode;
}

export function NameDialogShell({
  title,
  description,
  submitLabel,
  canSubmit,
  saving,
  dirty,
  pickerOpen,
  onPickerClose,
  onSubmit,
  onClose,
  children,
}: Props) {
  const { t, i18n } = useTranslation();
  const returnFocus = useReturnFocus(PAGE_HEADING_ID);
  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent
        dir={i18n.dir()}
        onInteractOutside={(event) => dirty && event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (!pickerOpen) return;
          event.preventDefault();
          onPickerClose();
        }}
        onCloseAutoFocus={returnFocus}
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-[var(--radius-xl)] border-[var(--color-divider)] bg-[var(--color-surface)] p-0 sm:max-w-[580px]"
      >
        <DialogHeader className="gap-1.5 ps-6 pe-12 pt-6 pb-4 text-start sm:text-start">
          <DialogTitle className="leading-snug font-bold">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 pt-1 pb-6">{children}</div>
          <div className="flex flex-wrap gap-3 border-t border-[var(--color-divider)] bg-[var(--color-surface-2)] px-6 py-4">
            <Button type="submit" loading={saving} disabled={!canSubmit}>
              {submitLabel}
            </Button>
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
              {t("serviceNames.form.cancel")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
