/**
 * @file Step-form engine shared by the dealer signup wizard and the admin
 * "Add dealer" page: step navigation, per-step validation, submit and
 * server-error routing. The caller supplies the step list, one schema per
 * step and the request to send.
 *
 * One RHF form holds every step's values (so Back/Next and server errors
 * never lose what the user typed). The resolver validates only the CURRENT
 * step's schema, selected through `stepRef`, so "Next" checks exactly the
 * fields on screen and inline blur validation works per step.
 *
 * The hook stays silent (no toasts); callers render server messages in an
 * error summary at the top of the step (DealerWizardErrorSummary).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, type FieldError, type Resolver } from "react-hook-form";
import { toNestErrors } from "@hookform/resolvers";
import type { TaxRegistrationStatus } from "../../types";
import {
  DEALER_REGISTER_DEFAULTS,
  TAX_STATUS_NOT_REGISTERED,
  type DealerFieldName,
  type DealerRegisterFormValues,
  type DealerStepDefinition,
  type DealerStepSchema,
} from "./dealerRegisterSchema";
import { resolveDealerServerError } from "./dealerServerErrors";

export interface DealerServerErrorState {
  /** Localized backend messages, verbatim. Empty → show the generic failure text. */
  messages: string[];
  /** Raw error text for unexpected failures (network etc.). */
  detail?: string;
}

/** Form values once every step validated: tax status is always chosen. */
export type ValidDealerFormValues = Omit<DealerRegisterFormValues, "taxRegistrationStatus"> & {
  taxRegistrationStatus: TaxRegistrationStatus;
};

interface UseDealerWizardOptions {
  steps: ReadonlyArray<DealerStepDefinition>;
  /** One schema per step, same order as `steps`. */
  schemas: ReadonlyArray<DealerStepSchema>;
  /** Sends the request; throw (AppError) to have the error routed to its step. */
  onSubmit: (values: ValidDealerFormValues) => Promise<void>;
}

export function useDealerWizard({ steps, schemas, onSubmit }: UseDealerWizardOptions) {
  const reviewIndex = steps.length - 1;
  const stepRef = useRef(0);
  const [step, setStep] = useState(0);
  const [reviewReached, setReviewReached] = useState(false);
  const [serverError, setServerError] = useState<DealerServerErrorState | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Field to focus once its step has rendered (a ref: no extra render needed).
  const pendingFocusRef = useRef<DealerFieldName | null>(null);

  const resolver = useCallback<Resolver<DealerRegisterFormValues>>(
    async (values, _context, options) => {
      const result = await schemas[stepRef.current].safeParseAsync(values);
      if (result.success) return { values, errors: {} };
      const flat: Record<string, FieldError> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key && !flat[key]) flat[key] = { type: issue.code, message: issue.message };
      }
      return { values: {}, errors: toNestErrors(flat, options) };
    },
    [schemas],
  );

  const form = useForm<DealerRegisterFormValues>({
    resolver,
    defaultValues: DEALER_REGISTER_DEFAULTS,
    mode: "onTouched",
  });

  const goTo = useCallback(
    (index: number) => {
      stepRef.current = index;
      setStep(index);
      if (index === reviewIndex) setReviewReached(true);
    },
    [reviewIndex],
  );

  // Focus a field once its step has rendered (after submit-time validation
  // or a server error moved the user to another step).
  useEffect(() => {
    const field = pendingFocusRef.current;
    if (!field) return;
    pendingFocusRef.current = null;
    form.setFocus(field);
  }, [step, form]);

  /** Focus now if the field's step is on screen, else right after it renders. */
  const focusField = useCallback(
    (field: DealerFieldName, fieldStep: number, currentStep: number) => {
      if (fieldStep === currentStep) form.setFocus(field);
      else pendingFocusRef.current = field;
    },
    [form],
  );

  /** Validates one step's fields; on failure moves there and focuses the first error. */
  const validateStep = useCallback(
    async (index: number) => {
      stepRef.current = index;
      const fields = [...steps[index].fields];
      const ok = fields.length === 0 || (await form.trigger(fields));
      if (!ok) {
        const firstInvalid = fields.find((f) => form.getFieldState(f).error);
        if (index !== step) goTo(index);
        else stepRef.current = step;
        if (firstInvalid) focusField(firstInvalid, index, step);
      } else {
        stepRef.current = step;
      }
      return ok;
    },
    [form, goTo, step, steps, focusField],
  );

  const next = useCallback(async () => {
    if (await validateStep(step)) goTo(Math.min(step + 1, reviewIndex));
  }, [goTo, step, validateStep, reviewIndex]);

  const back = useCallback(() => {
    if (step > 0) goTo(step - 1);
  }, [goTo, step]);

  const backToReview = useCallback(async () => {
    if (await validateStep(step)) goTo(reviewIndex);
  }, [goTo, step, validateStep, reviewIndex]);

  /** Only earlier steps, or any step once the review has been reached. */
  const jumpTo = useCallback(
    (index: number) => {
      if (index <= step || reviewReached) goTo(index);
    },
    [goTo, reviewReached, step],
  );

  const setTaxStatus = useCallback(
    (status: TaxRegistrationStatus) => {
      form.setValue("taxRegistrationStatus", status, { shouldDirty: true, shouldValidate: true });
      // Not registered: the VAT field hides and its value is never sent
      // (the API layer omits it); drop any stale error with it.
      if (status === TAX_STATUS_NOT_REGISTERED) form.clearErrors("vatNumber");
    },
    [form],
  );

  const submit = useCallback(async () => {
    if (isSubmitting) return;
    setServerError(null);
    // Re-check every step: values may have changed after visiting the review.
    for (let i = 0; i <= reviewIndex; i += 1) {
      if (!(await validateStep(i))) return;
    }
    stepRef.current = reviewIndex;

    const values = form.getValues();
    if (values.taxRegistrationStatus === null) return; // unreachable: business step validated it

    setIsSubmitting(true);
    try {
      await onSubmit({ ...values, taxRegistrationStatus: values.taxRegistrationStatus });
    } catch (err) {
      const resolution = resolveDealerServerError(err, steps);
      setServerError({
        messages: resolution.messages,
        detail: resolution.messages.length === 0 && err instanceof Error ? err.message : undefined,
      });
      goTo(resolution.targetStep);
      for (const { field, message } of resolution.fieldErrors) {
        form.setError(field, { type: "server", message });
      }
      if (resolution.fieldErrors.length > 0) {
        const first = steps[resolution.targetStep].fields.find((f) =>
          resolution.fieldErrors.some((e) => e.field === f),
        );
        if (first) focusField(first, resolution.targetStep, step);
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [form, goTo, onSubmit, validateStep, focusField, step, steps, reviewIndex, isSubmitting]);

  return {
    form,
    steps,
    step,
    stepKey: steps[step].key,
    isReview: step === reviewIndex,
    reviewReached,
    serverError,
    isSubmitting,
    next,
    back,
    backToReview,
    jumpTo,
    submit,
    setTaxStatus,
  };
}

export type DealerWizard = ReturnType<typeof useDealerWizard>;
