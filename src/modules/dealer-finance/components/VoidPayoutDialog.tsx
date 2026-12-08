import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import { ProviderDialog } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { useToast } from "@shared/components/ui/toastContext";
import type { DealerPayout } from "../types";
import { useVoidPayoutMutation } from "../hooks/useDealerPayoutMutations";
import { formatFinanceMoneyText } from "../lib/financeFormat";
import { FinanceInlineError } from "./FinanceErrorPanel";

/** Admin confirmation before voiding a payout (guide §4.4). */
export function VoidPayoutDialog({
  open,
  payout,
  onCancel,
  onVoided,
}: {
  open: boolean;
  payout: DealerPayout;
  onCancel: () => void;
  onVoided: () => void;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const mutation = useVoidPayoutMutation();

  const confirm = () => {
    mutation.mutate(payout.id, {
      onSuccess: () => {
        toast.success(t("dealerFinance.voidPayout.success"));
        onVoided();
      },
    });
  };

  return (
    <ProviderDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !mutation.isPending) {
          mutation.reset();
          onCancel();
        }
      }}
      blurBackdrop
      size="sm"
      title={t("dealerFinance.voidPayout.title")}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => {
              mutation.reset();
              onCancel();
            }}
          >
            {t("dealerFinance.actions.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={mutation.isPending}
            onClick={confirm}
          >
            <Trash2 aria-hidden className="size-4" />
            {mutation.isPending
              ? t("dealerFinance.voidPayout.submitting")
              : t("dealerFinance.voidPayout.submit")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm leading-relaxed text-[var(--color-ink-body)]">
          {t("dealerFinance.voidPayout.confirm", {
            reference: payout.reference ?? t("dealerFinance.payouts.noReference"),
            amount: formatFinanceMoneyText(payout.amount, i18n.language),
          })}
        </p>
        {mutation.isError && <FinanceInlineError error={mutation.error} />}
      </div>
    </ProviderDialog>
  );
}
