import { useTranslation } from "react-i18next";
import { Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProviderDialog } from "@shared/provider-ui";

interface Props {
  name: string;
  isPending: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

export function BlockUserDialog({ name, isPending, error, onConfirm, onClose }: Props) {
  const { t } = useTranslation();
  return (
    <ProviderDialog
      open
      onOpenChange={(open) => !open && !isPending && onClose()}
      title={t("chat.block.confirmTitle", { name })}
      size="sm"
      blurBackdrop
      footer={
        <>
          <Button type="button" variant="outline" disabled={isPending} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="button" variant="destructive" disabled={isPending} onClick={onConfirm}>
            {t(isPending ? "chat.block.blocking" : "chat.block.block")}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-4">
        <div
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-danger-50)]"
          aria-hidden
        >
          <Ban className="size-5 text-[var(--color-danger-500)]" />
        </div>
        <div className="min-w-0 space-y-2 text-sm leading-relaxed text-[var(--color-muted)]">
          <p>{t("chat.block.confirmBody")}</p>
          <p>{t("chat.block.confirmReversible")}</p>
          {error && (
            <p role="alert" className="text-[var(--color-danger-500)]">
              {error}
            </p>
          )}
        </div>
      </div>
    </ProviderDialog>
  );
}
