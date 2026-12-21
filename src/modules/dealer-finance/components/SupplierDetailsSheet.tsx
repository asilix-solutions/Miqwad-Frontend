import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ArrowLeftRight, FileText, HandCoins, SearchX, ShoppingBag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { AppError } from "@shared/types/api";
import { cn } from "@shared/lib/utils";
import type { DealerBalance, SupplierDetails } from "../types";
import { useSupplierDetailsQuery } from "../hooks/useSuppliersQueries";
import { useDealerBalanceQuery } from "../hooks/useDealerFinanceQueries";
import { formatFinanceDate } from "../lib/financeFormat";
import {
  AGING_BUCKETS,
  SUPPLIER_PAGES,
  daysSince,
  supplierPageLink,
  supplierShowsFinance,
  type SupplierPage,
} from "../lib/supplierList";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { SupplierAgingBar, SupplierBalance, SupplierStatusBadge } from "./SupplierFigures";
import { supplierDisplayName as supplierName } from "../lib/dealerName";
import { SupplierPhone } from "./SuppliersTable";
import { CommercialRateCard } from "./CommercialRateCard";
import { RecordPayoutButton } from "./RecordPayoutButton";
import { SupplierProductsSection } from "./SupplierProductsSection";

const PAGE_ICONS: Record<SupplierPage, ReactNode> = {
  sales: <ShoppingBag aria-hidden className="size-4" />,
  transactions: <ArrowLeftRight aria-hidden className="size-4" />,
  payouts: <HandCoins aria-hidden className="size-4" />,
  statement: <FileText aria-hidden className="size-4" />,
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-[var(--color-divider)] pt-5 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-bold text-[var(--color-ink-body)]">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn("min-w-0 space-y-0.5", wide && "sm:col-span-2")}>
      <dt className="text-xs text-[var(--color-muted)]">{label}</dt>
      <dd className="text-sm break-words text-[var(--color-ink-body)]">{children}</dd>
    </div>
  );
}

function FigureRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <dt className="text-sm text-[var(--color-ink-secondary)]">
        {label}
        {hint && <span className="block text-xs text-[var(--color-muted)]">{hint}</span>}
      </dt>
      <dd className="text-end">{children}</dd>
    </div>
  );
}

interface BalanceState {
  data: DealerBalance | undefined;
  isPending: boolean;
  isError: boolean;
  refetch: () => unknown;
}

/**
 * The two figures that look alike (guide §8.4): what we owe the supplier in
 * total, and what a payout can settle today, with the "Record payment" action.
 */
function PaymentPanel({ supplier, balance }: { supplier: SupplierDetails; balance: BalanceState }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface-2)] p-3">
      <dl className="grid grid-cols-2 gap-3">
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-semibold text-[var(--color-ink-secondary)]">
            {t("dealerFinance.suppliers.details.balanceDue")}
          </dt>
          <dd>
            <SupplierBalance
              value={supplier.outstandingBalance}
              currency={supplier.currency}
              className="text-lg"
            />
          </dd>
          <dd className="text-xs text-[var(--color-muted)]">
            {t("dealerFinance.suppliers.details.balanceDueHint")}
          </dd>
        </div>
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-semibold text-[var(--color-ink-secondary)]">
            {t("dealerFinance.suppliers.details.payableNow")}
          </dt>
          <dd aria-live="polite" aria-busy={balance.isPending}>
            {balance.data ? (
              <SupplierBalance
                value={balance.data.balanceDue}
                currency={supplier.currency}
                className="text-lg"
              />
            ) : balance.isError ? (
              <Button
                type="button"
                variant="link"
                size="xs"
                className="h-auto px-0"
                onClick={() => void balance.refetch()}
              >
                {t("dealerFinance.suppliers.details.payableNowFailed")}
              </Button>
            ) : (
              <Skeleton className="h-7 w-28 rounded" />
            )}
          </dd>
          <dd className="text-xs text-[var(--color-muted)]">
            {t("dealerFinance.suppliers.details.payableNowHint")}
          </dd>
        </div>
      </dl>
      <RecordPayoutButton
        block
        dealerId={supplier.id}
        dealerName={supplierName(supplier, t)}
        balanceDue={balance.data?.balanceDue}
        outstandingBalance={supplier.outstandingBalance}
        balanceFailed={balance.isError}
      />
    </div>
  );
}

/** Money figures, the payment action and the aging breakdown (dealers with a rate). */
function FiguresSection({
  supplier,
  balance,
}: {
  supplier: SupplierDetails;
  balance: BalanceState;
}) {
  const { t, i18n } = useTranslation();
  const days = supplier.oldestUnpaidSince ? daysSince(supplier.oldestUnpaidSince) : null;
  const age =
    days === null
      ? null
      : new Intl.NumberFormat(i18n.language.startsWith("ar") ? "ar-SA" : "en-US", {
          style: "unit",
          unit: "day",
          unitDisplay: "long",
        }).format(days);

  return (
    <Section title={t("dealerFinance.suppliers.details.figures")}>
      <PaymentPanel supplier={supplier} balance={balance} />
      <dl className="divide-y divide-[var(--color-divider)]">
        <FigureRow label={t("dealerFinance.suppliers.details.totalPurchases")}>
          <FinanceMoney value={supplier.totalPurchases} currency={supplier.currency} />
        </FigureRow>
        <FigureRow label={t("dealerFinance.suppliers.details.totalPaid")}>
          <FinanceMoney value={supplier.totalPaid} currency={supplier.currency} />
        </FigureRow>
        <FigureRow
          label={t("dealerFinance.suppliers.details.pendingDelivery")}
          hint={t("dealerFinance.suppliers.details.notPayableYet")}
        >
          <FinanceMoney
            value={supplier.pendingDelivery}
            currency={supplier.currency}
            className="text-[var(--color-muted)]"
          />
        </FigureRow>
        {supplier.oldestUnpaidSince && (
          <FigureRow label={t("dealerFinance.suppliers.details.oldestUnpaid")}>
            <span className="block text-sm tabular-nums">
              {formatFinanceDate(supplier.oldestUnpaidSince, i18n.language)}
            </span>
            {age && (
              <span
                className={cn(
                  "block text-xs font-medium",
                  days !== null && days > 90
                    ? "text-[var(--color-danger-600)]"
                    : "text-[var(--color-muted)]",
                )}
              >
                {age}
              </span>
            )}
          </FigureRow>
        )}
      </dl>
      <div className="space-y-2 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3">
        <p className="text-xs font-semibold text-[var(--color-ink-secondary)]">
          {t("dealerFinance.suppliers.aging.label")}
        </p>
        <SupplierAgingBar aging={supplier} currency={supplier.currency} />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
          {AGING_BUCKETS.map((key) => (
            <div
              key={key}
              className={cn(
                key === "unpaidOver90Days" && supplier.unpaidOver90Days > 0
                  ? "font-semibold text-[var(--color-danger-700)]"
                  : "text-[var(--color-ink-body)]",
              )}
            >
              <dt className="text-xs text-[var(--color-muted)]">
                {t(`dealerFinance.suppliers.aging.${key}`)}
              </dt>
              <dd className="text-sm">
                <FinanceMoney value={supplier[key]} currency={supplier.currency} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  );
}

function DetailsBody({ supplier, balance }: { supplier: SupplierDetails; balance: BalanceState }) {
  const { t } = useTranslation();
  const missing = (
    <span className="text-[var(--color-muted)]">
      {t("dealerFinance.suppliers.details.notProvided")}
    </span>
  );

  return (
    <div className="space-y-5">
      <CommercialRateCard dealerId={supplier.id} dealerName={supplierName(supplier, t)} />
      {supplierShowsFinance(supplier.commercialRate) ? (
        <FiguresSection supplier={supplier} balance={balance} />
      ) : (
        <SupplierProductsSection
          products={supplier.providerServices}
          currency={supplier.currency}
        />
      )}

      <Section title={t("dealerFinance.suppliers.details.identity")}>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t("dealerFinance.suppliers.details.companyName")}>
            {supplier.companyName ? <bdi>{supplier.companyName}</bdi> : missing}
          </Field>
          <Field label={t("dealerFinance.suppliers.details.fullName")}>
            {supplier.fullName ? <bdi>{supplier.fullName}</bdi> : missing}
          </Field>
          <Field label={t("dealerFinance.suppliers.details.phone")}>
            {supplier.phoneNumber ? (
              <a
                href={`tel:${supplier.phoneNumber}`}
                className="text-[var(--color-brand-blue)] hover:underline"
              >
                <SupplierPhone value={supplier.phoneNumber} />
              </a>
            ) : (
              missing
            )}
          </Field>
          <Field label={t("dealerFinance.suppliers.details.email")}>
            {supplier.email ? (
              <a
                href={`mailto:${supplier.email}`}
                className="break-all text-[var(--color-brand-blue)] hover:underline"
              >
                <bdi>{supplier.email}</bdi>
              </a>
            ) : (
              missing
            )}
          </Field>
        </dl>
      </Section>

      <Section title={t("dealerFinance.suppliers.details.tax")}>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t("dealerFinance.suppliers.details.vatNumber")}>
            {supplier.vatNumber ? (
              <bdi className="tabular-nums">{supplier.vatNumber}</bdi>
            ) : (
              missing
            )}
          </Field>
          <Field label={t("dealerFinance.suppliers.details.commercialRegister")}>
            {supplier.commercialRegister ? (
              <bdi className="tabular-nums">{supplier.commercialRegister}</bdi>
            ) : (
              missing
            )}
          </Field>
        </dl>
      </Section>

      <Section title={t("dealerFinance.suppliers.details.address")}>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t("dealerFinance.suppliers.details.address")} wide>
            {supplier.address ? <bdi>{supplier.address}</bdi> : missing}
          </Field>
          <Field label={t("dealerFinance.suppliers.details.city")}>
            {supplier.city ? <bdi>{supplier.city}</bdi> : missing}
          </Field>
        </dl>
      </Section>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex justify-between gap-4">
          <Skeleton className="h-4 w-28 rounded" />
          <Skeleton className="h-4 w-24 rounded" />
        </div>
      ))}
      <Skeleton className="h-24 w-full rounded-[var(--radius-md)]" />
      <Skeleton className="h-4 w-40 rounded" />
      <Skeleton className="h-4 w-56 rounded" />
    </div>
  );
}

interface SupplierDetailsSheetProps {
  supplierId: number | null;
  /** Name from the list row, shown while details load. */
  fallbackName: string | null;
  onClose: () => void;
}

/**
 * Supplier details from `GET /suppliers/{id}`: a side drawer on tablet and
 * desktop, a full-screen page on phones. Opened from `?supplier=<id>`.
 */
export function SupplierDetailsSheet({
  supplierId,
  fallbackName,
  onClose,
}: SupplierDetailsSheetProps) {
  const { t, i18n } = useTranslation();
  const query = useSupplierDetailsQuery(supplierId);
  // Loaded in parallel with the details (guide §8.4): `balanceDue` caps a payout.
  const balance = useDealerBalanceQuery(
    { kind: "admin", dealerId: supplierId ?? 0 },
    supplierId !== null,
  );
  const supplier = query.data;
  const notFound = query.error instanceof AppError && query.error.status === 404;
  const forbidden = query.error instanceof AppError && query.error.status === 403;
  const name = supplier
    ? supplierName(supplier, t)
    : (fallbackName ?? t("dealerFinance.suppliers.details.title"));

  return (
    <Sheet open={supplierId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="end"
        showCloseButton={false}
        dir={i18n.dir()}
        className="w-full max-w-none gap-0 p-0 md:max-w-lg"
      >
        <header className="flex items-start justify-between gap-3 border-b border-[var(--color-divider)] px-5 py-4">
          <div className="min-w-0 space-y-1.5">
            <SheetTitle className="text-lg font-bold break-words">
              <bdi>{name}</bdi>
            </SheetTitle>
            <SheetDescription
              className={cn("flex flex-wrap items-center gap-2", !supplier && "sr-only")}
            >
              <span>{t("dealerFinance.suppliers.details.title")}</span>
              {supplier && <SupplierStatusBadge isActive={supplier.isActive} />}
            </SheetDescription>
          </div>
          <SheetClose asChild>
            <Button
              type="button"
              variant="ghost"
              className="h-11 w-11 shrink-0 px-0"
              aria-label={t("dealerFinance.suppliers.details.close")}
            >
              <X aria-hidden className="size-5" />
            </Button>
          </SheetClose>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {query.isPending && supplierId !== null ? (
            <DetailsSkeleton />
          ) : notFound ? (
            <div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-[var(--color-surface-2)]">
                <SearchX aria-hidden className="size-7 text-[var(--color-muted)]" />
              </span>
              <p className="font-semibold">{t("dealerFinance.suppliers.details.notFound")}</p>
              <p className="max-w-xs text-sm text-[var(--color-muted)]">
                {t("dealerFinance.suppliers.details.notFoundHint")}
              </p>
              <SheetClose asChild>
                <Button type="button" variant="outline">
                  {t("dealerFinance.suppliers.details.close")}
                </Button>
              </SheetClose>
            </div>
          ) : query.isError ? (
            <FinanceErrorPanel
              error={query.error}
              onRetry={forbidden ? undefined : () => void query.refetch()}
            />
          ) : supplier ? (
            <DetailsBody supplier={supplier} balance={balance} />
          ) : null}
        </div>

        {supplier && supplierShowsFinance(supplier.commercialRate) && (
          <nav
            aria-label={t("dealerFinance.suppliers.details.links")}
            className="grid grid-cols-2 gap-2 border-t border-[var(--color-divider)] px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            {SUPPLIER_PAGES.map((page) => (
              <Button key={page} asChild variant="outline" className="h-11">
                <Link
                  to={supplierPageLink(supplier.id, page)}
                  state={{ dealerName: supplier.name }}
                >
                  {PAGE_ICONS[page]}
                  {t(`dealerFinance.suppliers.actions.${page}`)}
                </Link>
              </Button>
            ))}
          </nav>
        )}
      </SheetContent>
    </Sheet>
  );
}
