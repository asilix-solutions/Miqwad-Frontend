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
 * Validation timing ("reward early, punish late"):
 *  - Next / Submit validate the whole step at once, show every error under
 *    its field and focus the first one.
 *  - A field that is showing an error re-validates on every keystroke, so
 *    the message disappears the moment the value becomes valid. Fields
 *    without an error are first checked on blur (`mode: "onTouched"`).
 *  - A server error (400/409) on a field stays until the user edits that
 *    field: client rules alone can't prove "already registered" or a bank
 *    rejection wrong, so Next won't silently clear it.
 *  - Values the server rejected as already used (409 on email, phone,
 *    commercial register, VAT number, company name) are remembered for the
 *    session: typing one of them again shows the conflict at once, on its
 *    step, instead of after another full submit. This is the frontend-only
 *    duplicate check until the backend offers an availability endpoint.
 *
 * Once the review step has been reached, the primary action of every other
 * step is "Save and return to review" (`next` does that); `nextStep` still
 * moves one step forward for users who want to walk through the steps.
 *
 * Forward moves always go through Next / "Back to review", which validate
 * the current step; the stepper only jumps back.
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

/**
 * Fields whose validity depends on another field: when the key changes, the
 * listed fields are re-checked too (if the user already interacted with them).
 */
/** Fields whose 409 conflict means "this value is already registered". */
const UNIQUE_FIELDS: readonly DealerFieldName[] = [
  "email",
  "phone",
  "commercialRegister",
  "vatNumber",
  "companyName",
];

/** Comparison key for a unique value (emails are case-insensitive). */
function uniqueValueKey(field: DealerFieldName, value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  return field === "email" ? text.toLowerCase() : text;
}

const DEPENDENT_FIELDS: Partial<Record<DealerFieldName, readonly DealerFieldName[]>> = {
  password: ["confirmPassword"],
  taxRegistrationStatus: ["vatNumber"],
};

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
  // Server field errors with the value they were raised for; dropped as soon
  // as the user edits the field (see the form subscription below).
  const serverFieldErrorsRef = useRef(
    new Map<DealerFieldName, { message: string; value: unknown }>(),
  );
  // Values the server answered 409 for, per field: value key → message.
  const takenValuesRef = useRef(new Map<DealerFieldName, Map<string, string>>());

  const resolver = useCallback<Resolver<DealerRegisterFormValues>>(
    async (values, _context, options) => {
      const result = await schemas[stepRef.current].safeParseAsync(values);
      const flat: Record<string, FieldError> = {};
      if (!result.success) {
        for (const issue of result.error.issues) {
          const key = String(issue.path[0] ?? "");
          if (key && !flat[key]) flat[key] = { type: issue.code, message: issue.message };
        }
      }
      const stepFields = steps[stepRef.current].fields;
      for (const [field, taken] of takenValuesRef.current) {
        const message = taken.get(uniqueValueKey(field, values[field]));
        if (!flat[field] && message && stepFields.includes(field)) {
          flat[field] = { type: "server", message };
        }
      }
      for (const [field, serverError] of serverFieldErrorsRef.current) {
        if (!flat[field] && stepFields.includes(field) && values[field] === serverError.value) {
          flat[field] = { type: "server", message: serverError.message };
        }
      }
      if (Object.keys(flat).length === 0) return { values, errors: {} };
      return { values: {}, errors: toNestErrors(flat, options) };
    },
    [schemas, steps],
  );

  const form = useForm<DealerRegisterFormValues>({
    resolver,
    defaultValues: DEALER_REGISTER_DEFAULTS,
    mode: "onTouched",
  });

  // Live re-validation of fields that currently show an error (client or
  // server), plus their dependents. Untouched, error-free fields are left
  // alone so nobody is told "invalid" halfway through typing.
  useEffect(() => {
    return form.subscribe({
      formState: { values: true },
      callback: ({ name, type, values }) => {
        if (!name) return;
        const field = name as DealerFieldName;
        const serverError = serverFieldErrorsRef.current.get(field);
        if (serverError && (type === "change" || values[field] !== serverError.value)) {
          serverFieldErrorsRef.current.delete(field);
        }
        if (type !== "change") return;
        const { error, isTouched } = form.getFieldState(field);
        const toCheck: DealerFieldName[] = [];
        // A touched field is already re-validated on change by RHF itself.
        if (error && !isTouched) toCheck.push(field);
        for (const dependent of DEPENDENT_FIELDS[field] ?? []) {
          const state = form.getFieldState(dependent);
          if (state.error || state.isTouched) toCheck.push(dependent);
        }
        if (toCheck.length > 0) void form.trigger(toCheck);
      },
    });
  }, [form]);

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

  /** Validates the current step, then moves one step forward. */
  const nextStep = useCallback(async () => {
    if (await validateStep(step)) goTo(Math.min(step + 1, reviewIndex));
  }, [goTo, step, validateStep, reviewIndex]);

  const back = useCallback(() => {
    if (step > 0) goTo(step - 1);
  }, [goTo, step]);

  const backToReview = useCallback(async () => {
    if (await validateStep(step)) goTo(reviewIndex);
  }, [goTo, step, validateStep, reviewIndex]);

  /**
   * Primary forward action of a non-review step (the form's submit / Enter):
   * back to the review once it has been reached, else the next step.
   */
  const next = useCallback(
    () => (reviewReached ? backToReview() : nextStep()),
    [reviewReached, backToReview, nextStep],
  );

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
    serverFieldErrorsRef.current.clear();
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
        const value = form.getValues(field);
        serverFieldErrorsRef.current.set(field, { message, value });
        if (resolution.status === 409 && UNIQUE_FIELDS.includes(field)) {
          const taken = takenValuesRef.current.get(field) ?? new Map<string, string>();
          taken.set(uniqueValueKey(field, value), message);
          takenValuesRef.current.set(field, taken);
        }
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
    nextStep,
    back,
    backToReview,
    jumpTo,
    submit,
    setTaxStatus,
  };
}

export type DealerWizard = ReturnType<typeof useDealerWizard>;
