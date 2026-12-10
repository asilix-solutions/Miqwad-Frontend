/**
 * @file Wizard chrome shared by the dealer signup and the admin "Add dealer"
 * page: server-error summary and the Back / Next / Submit row.
 */

import { useTranslation } from "react-i18next";
import { AlertCircle, ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DealerWizard } from "./useDealerWizard";

const K = "auth.dealerSignup";

/** Server messages shown verbatim at the top of the step they belong to. */
export function DealerWizardErrorSummary({
  wizard,
  fallbackMessage,
  title,
  className,
}: {
  wizard: DealerWizard;
  /** Summary heading; defaults to the signup wording. */
  title?: string;
  /** Shown when the failure carries no localized server text (e.g. network). */
  fallbackMessage: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const { serverError } = wizard;
  if (!serverError) return null;
  return (
    <div
      role="alert"
      className={`flex gap-2 rounded-[var(--radius-md)] bg-[#E3460F]/[0.06] p-[var(--space-3)] ring-1 ring-[#E3460F]/25 ${className ?? ""}`}
    >
      <AlertCircle size={18} className="mt-0.5 shrink-0 text-[#E3460F]" aria-hidden />
      <div className="min-w-0">
        <p className="txt-caption font-main font-[var(--fw-ibm-semibold)] text-[#0F1222]">
          {title ?? t(`${K}.serverErrorTitle`)}
        </p>
        {serverError.messages.length > 0 ? (
          <ul className="mt-1 list-disc space-y-0.5 ps-4">
            {serverError.messages.map((message) => (
              <li
                key={message}
                dir="auto"
                className="txt-caption font-main text-start text-[#0F1222]"
              >
                {message}
              </li>
            ))}
          </ul>
        ) : (
          <p className="txt-caption font-main mt-1 text-[#0F1222]">
            {fallbackMessage}
            {serverError.detail ? ` (${serverError.detail})` : ""}
          </p>
        )}
      </div>
    </div>
  );
}

/** Back / Next (or Submit on the review step), plus "back to review" once reached. */
export function DealerWizardActions({
  wizard,
  submitLabel,
  submittingLabel,
  className,
}: {
  wizard: DealerWizard;
  submitLabel: string;
  submittingLabel: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const { step, isReview, isSubmitting } = wizard;
  return (
    <div className={className}>
      <div className="flex items-center gap-[var(--space-3)]">
        {step > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={wizard.back}
            disabled={isSubmitting}
            className="flex-1"
          >
            <ArrowRight size={16} className="ltr:rotate-180" aria-hidden />
            {t(`${K}.back`)}
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} className="flex-[2]">
          {isSubmitting && <Loader2 size={18} className="animate-spin" aria-hidden />}
          {isReview ? (isSubmitting ? submittingLabel : submitLabel) : t(`${K}.next`)}
          {!isReview && <ArrowLeft size={16} className="ltr:rotate-180" aria-hidden />}
        </Button>
      </div>

      {wizard.reviewReached && !isReview && (
        <button
          type="button"
          onClick={() => void wizard.backToReview()}
          className="txt-caption font-main mt-[var(--space-3)] w-full text-center font-[var(--fw-ibm-semibold)] text-[var(--color-brand-orange)] hover:underline"
        >
          {t(`${K}.backToReview`)}
        </button>
      )}
    </div>
  );
}
