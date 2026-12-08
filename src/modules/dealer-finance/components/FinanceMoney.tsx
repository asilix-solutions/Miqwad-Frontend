import { useTranslation } from "react-i18next";
import { SaudiRiyalIcon } from "@shared/components/icons/SaudiRiyalIcon";
import { cn } from "@shared/lib/utils";
import { formatFinanceAmount } from "../lib/financeFormat";

interface FinanceMoneyProps {
  value: number;
  className?: string;
  /** Renders a leading minus for deductions (value stays positive). */
  negative?: boolean;
}

/** SAR amount with two decimals and the official riyal symbol. */
export function FinanceMoney({ value, className, negative }: FinanceMoneyProps) {
  const { t, i18n } = useTranslation();
  return (
    <bdi className={cn("inline-flex items-center gap-1 whitespace-nowrap tabular-nums", className)}>
      {negative && (
        <>
          <span aria-hidden>−</span>
          <span className="sr-only">{t("dealerFinance.minus")}</span>
        </>
      )}
      <span>{formatFinanceAmount(value, i18n.language)}</span>
      <SaudiRiyalIcon className="size-[0.85em] shrink-0" />
      <span className="sr-only">{t("dealerFinance.currency")}</span>
    </bdi>
  );
}
