/**
 * @file ChangePhoneDialog.tsx
 *
 * Two-step phone change for the signed-in user (`POST /api/profile/
 * change-phone-number`, then `/verify` with the 6-digit code). The phone is
 * not part of `PUT /api/profile`, so this OTP flow is the only way to change
 * it; it is opened from the account edit dialog and from the security card.
 *
 * The new number is typed after a fixed "+966" country code. Pasted forms
 * (05…, 9665…, 009665…, +966 …, Arabic digits) are reduced to the local
 * 9 digits as the user types, and the number is sent as `00966XXXXXXXXX`,
 * the form the backend stores and signup/login send.
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useToast } from "@shared/components/ui/toastContext";
import { ProviderDialog, ProviderInput } from "@shared/provider-ui";
import {
  accountChangePhoneRequestSchema,
  accountChangePhoneVerifySchema,
  type AccountChangePhoneRequestFormInput,
  type AccountChangePhoneRequestFormValues,
  type AccountChangePhoneVerifyFormInput,
  type AccountChangePhoneVerifyFormValues,
} from "../schemas/accountProfile.schemas";
import {
  useChangeAccountPhoneRequestMutation,
  useChangeAccountPhoneVerifyMutation,
} from "../hooks/useProfileQueries";
import { formatSaudiMobile, toBackendSaudiMobile, toLocalSaudiMobile } from "../lib/saudiPhone";
import { SaudiMobileInput } from "./SaudiMobileInput";
import { accountBtnPrimary, accountBtnSecondary } from "./accountButtons";

/** Keeps "+966 5…" left-to-right inside an Arabic sentence (LRI … PDI). */
const isolateLtr = (value: string) => `\u2066${value}\u2069`;

interface ChangePhoneDialogProps {
  /** The phone as GET /api/profile returned it; sent back as `oldPhoneNumber`. */
  currentPhone: string | null;
  onClose: () => void;
}

export function ChangePhoneDialog({ currentPhone, onClose }: ChangePhoneDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [step, setStep] = useState<"request" | "verify">("request");
  const [pendingNewPhone, setPendingNewPhone] = useState("");

  const requestMutation = useChangeAccountPhoneRequestMutation();
  const verifyMutation = useChangeAccountPhoneVerifyMutation();
  const isPending = requestMutation.isPending || verifyMutation.isPending;

  const requestForm = useForm<
    AccountChangePhoneRequestFormInput,
    unknown,
    AccountChangePhoneRequestFormValues
  >({
    resolver: zodResolver(accountChangePhoneRequestSchema),
    defaultValues: { newPhoneNumber: "" },
  });

  const verifyForm = useForm<
    AccountChangePhoneVerifyFormInput,
    unknown,
    AccountChangePhoneVerifyFormValues
  >({
    resolver: zodResolver(accountChangePhoneVerifySchema),
    defaultValues: { code: "" },
  });

  const sendCode = (newPhoneNumber: string, onSent?: () => void) => {
    requestMutation.mutate(
      { oldPhoneNumber: currentPhone ?? "", newPhoneNumber },
      {
        onSuccess: () => onSent?.(),
        onError: () => toast.error(t("accountProfile.phone.requestFailed")),
      },
    );
  };

  const onSubmitRequest = (data: AccountChangePhoneRequestFormValues) => {
    if (currentPhone && toLocalSaudiMobile(currentPhone) === data.newPhoneNumber) {
      requestForm.setError("newPhoneNumber", {
        message: "accountProfile.phone.errors.samePhone",
      });
      return;
    }
    const newPhoneNumber = toBackendSaudiMobile(data.newPhoneNumber);
    sendCode(newPhoneNumber, () => {
      setPendingNewPhone(newPhoneNumber);
      setStep("verify");
    });
  };

  const onSubmitVerify = (data: AccountChangePhoneVerifyFormValues) => {
    verifyMutation.mutate(
      { newPhoneNumber: pendingNewPhone, code: data.code },
      {
        onSuccess: () => {
          toast.success(t("accountProfile.phone.success"));
          onClose();
        },
        onError: () => toast.error(t("accountProfile.phone.verifyFailed")),
      },
    );
  };

  const requestError = requestForm.formState.errors.newPhoneNumber?.message;
  const codeError = verifyForm.formState.errors.code?.message;

  return (
    <ProviderDialog
      open
      onOpenChange={(open) => {
        if (!open && !isPending) onClose();
      }}
      title={t("accountProfile.phone.title")}
      description={
        step === "verify"
          ? t("accountProfile.phone.codeSentNotice", {
              phone: isolateLtr(formatSaudiMobile(pendingNewPhone) ?? pendingNewPhone),
            })
          : t("accountProfile.phone.otpNotice")
      }
      size="sm"
      footer={
        step === "request" ? (
          <>
            <button type="button" onClick={onClose} className={accountBtnSecondary}>
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              form="change-phone-request-form"
              disabled={requestMutation.isPending}
              className={accountBtnPrimary}
            >
              {requestMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              )}
              {t("accountProfile.phone.sendCode")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setStep("request")}
              disabled={isPending}
              className={accountBtnSecondary}
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              {t("accountProfile.phone.back")}
            </button>
            <button
              type="submit"
              form="change-phone-verify-form"
              disabled={verifyMutation.isPending}
              className={accountBtnPrimary}
            >
              {verifyMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {t("accountProfile.phone.verify")}
            </button>
          </>
        )
      }
    >
      {step === "request" ? (
        <form
          id="change-phone-request-form"
          onSubmit={requestForm.handleSubmit(onSubmitRequest)}
          noValidate
          className="space-y-4"
        >
          <p className="text-sm text-[var(--color-muted)]">
            {t("accountProfile.phone.currentPhone", {
              phone: isolateLtr(formatSaudiMobile(currentPhone) ?? "—"),
            })}
          </p>
          <Controller
            control={requestForm.control}
            name="newPhoneNumber"
            render={({ field }) => (
              <SaudiMobileInput
                ref={field.ref}
                id="newPhoneNumber"
                name={field.name}
                value={field.value}
                onBlur={field.onBlur}
                onValueChange={field.onChange}
                autoFocus
                label={t("accountProfile.phone.newPhoneNumber")}
                hint={t("accountProfile.phone.hint")}
                error={requestError ? t(requestError) : undefined}
              />
            )}
          />
        </form>
      ) : (
        <form
          id="change-phone-verify-form"
          onSubmit={verifyForm.handleSubmit(onSubmitVerify)}
          noValidate
          className="space-y-4"
        >
          <ProviderInput
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            dir="ltr"
            maxLength={6}
            autoFocus
            label={t("accountProfile.phone.code")}
            error={codeError ? t(codeError) : undefined}
            {...verifyForm.register("code")}
          />
          <button
            type="button"
            onClick={() => sendCode(pendingNewPhone)}
            disabled={requestMutation.isPending}
            className="text-xs font-medium text-[var(--color-brand-orange)] hover:underline disabled:opacity-60"
          >
            {t("accountProfile.phone.resend")}
          </button>
        </form>
      )}
    </ProviderDialog>
  );
}
