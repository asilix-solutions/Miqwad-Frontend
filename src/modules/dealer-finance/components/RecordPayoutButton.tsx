import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { HandCoins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@shared/lib/utils";
import { payoutAvailability } from "../lib/payoutForm";
import { RecordPayoutDialog } from "./RecordPayoutDialog";

interface RecordPayoutButtonProps {
  dealerId: number;
  dealerName: string;
  /** `GET /financial-accounts/{id}` → `balanceDue`; `undefined` while loading or failed. */
  balanceDue: number | undefined;
  /** `GET /suppliers/{id}` → `outstandingBalance`, used only for the disabled hint. */
  outstandingBalance?: number | null;
  /** The balance request failed: keep the button usable so the dialog can retry. */
  balanceFailed?: boolean;
  block?: boolean;
  className?: string;
}

/**
 * Admin "Record payment" action shared by the supplier drawer and the dealer
 * finance page (guide §8.4): enabled only while `balanceDue > 0`; otherwise
 * disabled with a visible reason, since a disabled button cannot show a tooltip.
 */
export function RecordPayoutButton({
  dealerId,
  dealerName,
  balanceDue,
  outstandingBalance,
  balanceFailed = false,
  block = false,
  className,
}: RecordPayoutButtonProps) {
  const { t } = useTranslation();
  const hintId = useId();
  const [open, setOpen] = useState(false);
  const availability =
    balanceDue === undefined ? null : payoutAvailability(balanceDue, outstandingBalance);
  const blocked = availability !== null && availability !== "payable";
  const disabled = blocked || (availability === null && !balanceFailed);

  return (
    <div className={cn("space-y-1.5", className)}>
      <Button
        type="button"
        block={block}
        disabled={disabled}
        aria-busy={availability === null && !balanceFailed}
        aria-describedby={blocked ? hintId : undefined}
        onClick={() => setOpen(true)}
        className="print:hidden"
      >
        <HandCoins aria-hidden className="size-4" />
        {t("dealerFinance.actions.recordPayout")}
      </Button>
      {blocked && (
        <p id={hintId} className="text-xs text-[var(--color-muted)]">
          {availability === "awaitingDelivery"
            ? t("dealerFinance.recordPayout.awaitingDelivery")
            : t("dealerFinance.recordPayout.nothingPayable")}
        </p>
      )}
      {open && (
        <RecordPayoutDialog
          open
          dealerId={dealerId}
          dealerName={dealerName}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
