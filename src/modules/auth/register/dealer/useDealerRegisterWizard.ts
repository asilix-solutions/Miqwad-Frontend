/**
 * @file Dealer signup wizard logic: step navigation, per-step validation,
 * submit to POST /api/auth/register/dealer and server-error routing.
 *
 * One RHF form holds every step's values (so Back/Next and server errors
 * never lose what the user typed). The resolver validates only the CURRENT
 * step's schema, selected through `stepRef`, so "Next" checks exactly the
 * fields on screen and inline blur validation works per step.
 *
 * The hook stays silent (no toasts); the wizard renders server messages in
 * an error summary at the top of the step.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, type FieldError, type Resolver } from "react-hook-form";
import { toNestErrors } from "@hookform/resolvers";
import { useRegisterDealerMutation } from "../../hooks/useAuthMutations";
import {
  DEALER_REGISTER_DEFAULTS,
  DEALER_REVIEW_STEP_INDEX,
  DEALER_STEP_SCHEMAS,
  DEALER_STEPS,
  TAX_STATUS_NOT_REGISTERED,
  type DealerFieldName,
  type DealerRegisterFormValues,
} from "./dealerRegisterSchema";
import { resolveDealerServerError } from "./dealerServerErrors";

export interface DealerServerErrorState {
  /** Localized backend messages, verbatim. Empty → show the generic failure text. */
  messages: string[];
  /** Raw error text for unexpected failures (network etc.). */
  detail?: string;
}

export function useDealerRegisterWizard() {
  const mutation = useRegisterDealerMutation();
  const stepRef = useRef(0);
  const [step, setStep] = useState(0);
  const [reviewReached, setReviewReached] = useState(false);
  const [serverError, setServerError] = useState<DealerServerErrorState | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  // Field to focus once its step has rendered (a ref: no extra render needed).
  const pendingFocusRef = useRef<DealerFieldName | null>(null);

  const resolver = useCallback<Resolver<DealerRegisterFormValues>>(
    async (values, _context, options) => {
      const result = await DEALER_STEP_SCHEMAS[stepRef.current].safeParseAsync(values);
      if (result.success) return { values, errors: {} };
      const flat: Record<string, FieldError> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key && !flat[key]) flat[key] = { type: issue.code, message: issue.message };
      }
      return { values: {}, errors: toNestErrors(flat, options) };
    },
    [],
  );

  const form = useForm<DealerRegisterFormValues>({
    resolver,
    defaultValues: DEALER_REGISTER_DEFAULTS,
    mode: "onTouched",
  });

  const goTo = useCallback((index: number) => {
    stepRef.current = index;
    setStep(index);
    if (index === DEALER_REVIEW_STEP_INDEX) setReviewReached(true);
  }, []);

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
      const fields = [...DEALER_STEPS[index].fields];
      const ok = await form.trigger(fields);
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
    [form, goTo, step, focusField],
  );

  const next = useCallback(async () => {
    if (await validateStep(step)) goTo(Math.min(step + 1, DEALER_REVIEW_STEP_INDEX));
  }, [goTo, step, validateStep]);

  const back = useCallback(() => {
    if (step > 0) goTo(step - 1);
  }, [goTo, step]);

  const backToReview = useCallback(async () => {
    if (await validateStep(step)) goTo(DEALER_REVIEW_STEP_INDEX);
  }, [goTo, step, validateStep]);

  /** Only earlier steps, or any step once the review has been reached. */
  const jumpTo = useCallback(
    (index: number) => {
      if (index <= step || reviewReached) goTo(index);
    },
    [goTo, reviewReached, step],
  );

  const setTaxStatus = useCallback(
    (status: 1 | 2) => {
      form.setValue("taxRegistrationStatus", status, { shouldDirty: true, shouldValidate: true });
      // Not registered: the VAT field hides and its value is never sent
      // (the API layer omits it); drop any stale error with it.
      if (status === TAX_STATUS_NOT_REGISTERED) form.clearErrors("vatNumber");
    },
    [form],
  );

  const submit = useCallback(async () => {
    setServerError(null);
    // Re-check every step: values may have changed after visiting the review.
    for (let i = 0; i <= DEALER_REVIEW_STEP_INDEX; i += 1) {
      if (!(await validateStep(i))) return;
    }
    stepRef.current = DEALER_REVIEW_STEP_INDEX;

    const values = form.getValues();
    if (values.taxRegistrationStatus === null) return; // unreachable: step 2 validated it

    try {
      const res = await mutation.mutateAsync({
        ...values,
        taxRegistrationStatus: values.taxRegistrationStatus,
      });
      setRegisteredEmail(res.email || values.email.trim());
    } catch (err) {
      const resolution = resolveDealerServerError(err);
      setServerError({
        messages: resolution.messages,
        detail: resolution.messages.length === 0 && err instanceof Error ? err.message : undefined,
      });
      goTo(resolution.targetStep);
      for (const { field, message } of resolution.fieldErrors) {
        form.setError(field, { type: "server", message });
      }
      if (resolution.fieldErrors.length > 0) {
        const first = DEALER_STEPS[resolution.targetStep].fields.find((f) =>
          resolution.fieldErrors.some((e) => e.field === f),
        );
        if (first) focusField(first, resolution.targetStep, step);
      }
    }
  }, [form, goTo, mutation, validateStep, focusField, step]);

  return {
    form,
    step,
    reviewReached,
    serverError,
    registeredEmail,
    isSubmitting: mutation.isPending,
    next,
    back,
    backToReview,
    jumpTo,
    submit,
    setTaxStatus,
  };
}
