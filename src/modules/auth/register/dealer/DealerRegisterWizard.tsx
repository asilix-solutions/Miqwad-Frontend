/**
 * @file /register/dealer — multi-step dealer signup inside <AuthLayout/>.
 *
 * Steps: Account → Business & Tax → National Address → Bank Account →
 * Review & Terms. Each step is validated before moving on (same rules as
 * the backend); submit goes to POST /api/auth/register/dealer and then the
 * shared inline email-OTP verify phase takes over (no token on register).
 * Server errors show in a summary at the top of the step they belong to;
 * everything the user typed is kept.
 */

import { useEffect, useRef, type FormEvent } from "react";
import { FormProvider } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, Store } from "lucide-react";
import { AuthLayout } from "@shared/components/layout/AuthLayout";
import { Stepper } from "@shared/components/ui/stepper";
import { RegisterVerifyEmailPanel } from "../components/RegisterVerifyEmailPanel";
import { useDealerRegisterWizard } from "./useDealerRegisterWizard";
import { DealerWizardActions, DealerWizardErrorSummary } from "./DealerWizardChrome";
import { DealerStepBody } from "./DealerRegisterSteps";

const K = "auth.dealerSignup";

export function DealerRegisterWizard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const wizard = useDealerRegisterWizard();
  const { step, steps, stepKey, isReview, isSubmitting, registeredEmail } = wizard;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // On step change: bring the step into view and move focus to its title so
  // keyboard and screen-reader users land at the start of the new step.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    void (isReview ? wizard.submit() : wizard.next());
  };

  const onTopBack = () => {
    if (step > 0) wizard.back();
    else navigate(-1);
  };

  if (registeredEmail) {
    return (
      <AuthLayout>
        <div className="text-center">
          <RegisterVerifyEmailPanel email={registeredEmail} />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout wide>
      {/* Back: previous step, or leave the wizard from step 1 */}
      <button
        type="button"
        onClick={onTopBack}
        aria-label={t(`${K}.back`)}
        className="absolute start-0 top-0 flex h-[var(--space-10)] w-[var(--space-10)] items-center justify-center rounded-[var(--radius-md)] bg-white shadow-[var(--shadow-card)]"
      >
        <ChevronRight size={20} className="text-[#0F1222] ltr:rotate-180" />
      </button>

      <div className="mb-[var(--space-4)] flex h-14 w-14 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--color-brand-orange)]/10">
        <Store size={28} className="text-[var(--color-brand-orange)]" aria-hidden />
      </div>

      <h2 className="txt-display-m font-main text-start font-[var(--fw-ibm-bold)] text-[#0F1222]">
        {t("providers.registerTypes.dealer.title")}
      </h2>
      <p className="txt-subtitle font-main mt-[var(--space-2)] text-start text-[#7A7E95]">
        {t(`${K}.subtitle`)}
      </p>

      <nav aria-label={t(`${K}.progressLabel`)} className="mt-[var(--space-6)]">
        <Stepper
          compact
          steps={steps.map((s) => ({ label: t(`${K}.steps.${s.key}`) }))}
          currentStep={step}
          onStepClick={wizard.jumpTo}
        />
      </nav>

      <div className="mt-[var(--space-6)]">
        <p className="txt-caption font-main text-start text-[#7A7E95]">
          {t(`${K}.stepOf`, { current: step + 1, total: steps.length })}
        </p>
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="txt-title font-main mt-1 text-start font-[var(--fw-ibm-bold)] text-[#0F1222] outline-none"
        >
          {t(`${K}.steps.${stepKey}`)}
        </h3>
        <p className="txt-caption font-main mt-1 text-start text-[#7A7E95]">
          {t(`${K}.stepHints.${stepKey}`)}
        </p>
      </div>

      <DealerWizardErrorSummary
        wizard={wizard}
        fallbackMessage={t("auth.providerSignup.createFailed")}
        className="mt-[var(--space-4)]"
      />

      <FormProvider {...wizard.form}>
        <form onSubmit={onSubmit} noValidate className="mt-[var(--space-5)]">
          <DealerStepBody wizard={wizard} />

          <DealerWizardActions
            wizard={wizard}
            submitLabel={t("auth.providerSignup.submitButton")}
            submittingLabel={t("auth.providerSignup.submitting")}
            className="mt-[var(--space-6)]"
          />
        </form>
      </FormProvider>

      <p className="txt-caption font-main mt-[var(--space-6)] text-center">
        <Link to="/register" className="text-[#7A7E95] hover:underline">
          {t("auth.providerSignup.backToChoose")}
        </Link>
      </p>
      <p className="txt-caption font-main mt-[var(--space-2)] text-center">
        <span className="text-[#7A7E95]">{t("auth.providerSignup.hasAccount")} </span>
        <Link
          to="/login"
          className="font-[var(--fw-ibm-semibold)] text-[var(--color-brand-orange)] hover:underline"
        >
          {t("auth.providerSignup.signInLink")}
        </Link>
      </p>
    </AuthLayout>
  );
}
