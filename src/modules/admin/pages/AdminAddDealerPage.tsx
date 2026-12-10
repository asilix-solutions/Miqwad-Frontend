/**
 * @file /admin/users/new-dealer — admin "Add dealer" page, opened from the
 * "Add dealer" button next to "Add admin" on the Users page.
 *
 * Posts to POST /api/Users with role 2 and the nested `dealer` object
 * (business, ZATCA tax, national address, payout bank). It reuses the
 * public dealer signup's steps, fields, validators, IBAN/address helpers
 * and server-error routing (`@modules/auth/register/dealer/*`), so both
 * forms stay identical. Admin differences: no password (the backend emails
 * the dealer a set-password link), phone optional, no terms.
 *
 * A dedicated page rather than a dialog: four sections and ~16 fields read
 * better as a stepper with room for inline errors, and fit small screens.
 * On 201 → toast + the new dealer's details page (`data.id`); on any error
 * every value is kept and the user is moved to the step of the field.
 */

import { useCallback, useEffect, useRef, type FormEvent } from "react";
import { FormProvider } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Stepper } from "@shared/components/ui/stepper";
import { useToast } from "@shared/components/ui/toastContext";
import {
  ADMIN_DEALER_STEP_SCHEMAS,
  ADMIN_DEALER_STEPS,
} from "@modules/auth/register/dealer/dealerRegisterSchema";
import {
  useDealerWizard,
  type ValidDealerFormValues,
} from "@modules/auth/register/dealer/useDealerWizard";
import { DealerStepBody } from "@modules/auth/register/dealer/DealerRegisterSteps";
import {
  DealerWizardActions,
  DealerWizardErrorSummary,
} from "@modules/auth/register/dealer/DealerWizardChrome";
import { useCreateDealerMutation } from "../hooks/useAdminQueries";

const K = "admin.addDealer";
const STEP_LABELS = "auth.dealerSignup.steps";

export function AdminAddDealerPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { mutateAsync } = useCreateDealerMutation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const BackIcon = i18n.dir() === "rtl" ? ArrowRight : ArrowLeft;

  const onSubmit = useCallback(
    async (values: ValidDealerFormValues) => {
      const created = await mutateAsync({
        fullName: values.fullName,
        email: values.email,
        phone: values.phone,
        identityNumber: values.identityNumber,
        dealer: values,
      });
      toast.success(t(`${K}.successToast`, { name: values.companyName.trim() }));
      navigate(created.id ? `/admin/users/${created.id}` : "/admin/users");
    },
    [mutateAsync, navigate, t, toast],
  );

  const wizard = useDealerWizard({
    steps: ADMIN_DEALER_STEPS,
    schemas: ADMIN_DEALER_STEP_SCHEMAS,
    onSubmit,
  });
  const { step, steps, stepKey, isReview, isSubmitting } = wizard;

  // On step change: bring the step into view and move focus to its title.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    void (isReview ? wizard.submit() : wizard.next());
  };

  const showPasswordNotice = stepKey === "account" || isReview;
  const stepperSteps = steps.map((s) => ({ label: t(`${STEP_LABELS}.${s.key}`) }));

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex items-start gap-3">
        <Button asChild variant="ghost" size="icon" className="mt-1 shrink-0 rounded-full">
          <Link to="/admin/users" aria-label={t(`${K}.backToUsers`)}>
            <BackIcon className="h-5 w-5 text-[var(--color-muted)]" aria-hidden />
          </Link>
        </Button>
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight text-[var(--color-ink-body)]">
            {t(`${K}.title`)}
          </h1>
          <p className="text-muted-foreground">{t(`${K}.subtitle`)}</p>
        </div>
      </div>

      <nav aria-label={t(`${K}.progressLabel`)}>
        {/* Labels on sm+; circles only on phones, where the step title below names the step. */}
        <Stepper
          className="hidden sm:block"
          steps={stepperSteps}
          currentStep={step}
          onStepClick={wizard.jumpTo}
        />
        <Stepper
          compact
          className="sm:hidden"
          steps={stepperSteps}
          currentStep={step}
          onStepClick={wizard.jumpTo}
        />
      </nav>

      <div>
        <p className="txt-caption font-main text-start text-[var(--color-muted)]">
          {t("auth.dealerSignup.stepOf", { current: step + 1, total: steps.length })}
        </p>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="txt-title font-main mt-1 text-start font-[var(--fw-ibm-bold)] text-[var(--color-ink-body)] outline-none"
        >
          {t(`${STEP_LABELS}.${stepKey}`)}
        </h2>
        <p className="txt-caption font-main mt-1 text-start text-[var(--color-muted)]">
          {t(`${K}.stepHints.${stepKey}`)}
        </p>
      </div>

      {showPasswordNotice && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-info-500)] bg-[color-mix(in_srgb,var(--color-info-500)_10%,transparent)] p-3">
          <MailCheck className="h-5 w-5 shrink-0 text-[var(--color-info-500)]" aria-hidden />
          <p className="text-sm text-[var(--color-ink-body)]">{t(`${K}.setPasswordNotice`)}</p>
        </div>
      )}

      <DealerWizardErrorSummary
        wizard={wizard}
        title={t(`${K}.serverErrorTitle`)}
        fallbackMessage={t(`${K}.createFailed`)}
      />

      <FormProvider {...wizard.form}>
        <form onSubmit={handleSubmit} noValidate>
          <DealerStepBody wizard={wizard} variant="admin" />
          <DealerWizardActions
            wizard={wizard}
            submitLabel={t(`${K}.submit`)}
            submittingLabel={t(`${K}.submitting`)}
            className="mt-[var(--space-6)]"
          />
        </form>
      </FormProvider>
    </div>
  );
}
