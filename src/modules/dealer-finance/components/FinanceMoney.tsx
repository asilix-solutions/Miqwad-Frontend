import { useTranslation } from "react-i18next";
import { SaudiRiyalIcon } from "@shared/components/icons/SaudiRiyalIcon";
import { cn } from "@shared/lib/utils";
import { formatFinanceAmount } from "../lib/financeFormat";

interface FinanceMoneyProps {
  value: number;
  className?: string;
  /** Renders a leading minus for deductions (value stays positive). */
  negative?: boolean;
  /** Also renders a leading plus for positive values (signed ledger amounts). */
  signed?: boolean;
  /** ISO code from the response; anything other than SAR is written as text. */
  currency?: string;
}

/** SAR amount with two decimals and the official riyal symbol. */
export function FinanceMoney({
  value,
  className,
  negative,
  signed,
  currency = "SAR",
}: FinanceMoneyProps) {
  const { t, i18n } = useTranslation();
  // A negative amount (e.g. a balance owed to Miqwad) gets the same accessible minus.
  const showMinus = negative ? value >= 0 : value < 0;
  const showPlus = signed && !showMinus && value !== 0;
  return (
    <bdi className={cn("inline-flex items-center gap-1 whitespace-nowrap tabular-nums", className)}>
      {showMinus && (
        <>
          <span aria-hidden>−</span>
          <span className="sr-only">{t("dealerFinance.minus")}</span>
        </>
      )}
      {showPlus && <span aria-hidden>+</span>}
      <span>{formatFinanceAmount(Math.abs(value), i18n.language)}</span>
      {currency === "SAR" ? (
        <>
          <SaudiRiyalIcon className="size-[0.85em] shrink-0" />
          <span className="sr-only">{t("dealerFinance.currency")}</span>
        </>
      ) : (
        <span>{currency}</span>
      )}
    </bdi>
  );
}
