/**
 * @file AccountSecurityActions.tsx
 *
 * "Change password" and "Change phone" buttons for the signed-in provider,
 * each opening its own deferred-mounted dialog (password reset, two-step
 * phone-change OTP). Backed by the role-neutral /api/profile hooks.
 *
 * Extracted from `ProviderAccountPage` unchanged so the dealer profile can
 * place the same actions in its own layout. Renders only the two buttons
 * (wrap them in your own container) plus the dialogs, which portal out.
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Phone, KeyRound, Eye, EyeOff, Loader2, ArrowLeft } from "lucide-react";
import { useToast } from "@shared/components/ui/toastContext";
import { ProviderDialog, ProviderInput } from "@shared/provider-ui";
import {
  accountResetPasswordSchema,
  accountChangePhoneRequestSchema,
  accountChangePhoneVerifySchema,
  type AccountResetPasswordFormValues,
  type AccountChangePhoneRequestFormInput,
  type AccountChangePhoneRequestFormValues,
  type AccountChangePhoneVerifyFormInput,
  type AccountChangePhoneVerifyFormValues,
} from "../schemas/accountProfile.schemas";
import { formatSaudiMobile, toBackendSaudiMobile, toLocalSaudiMobile } from "../lib/saudiPhone";

/** Keeps "+966 5…" left-to-right inside an Arabic sentence (LRI … PDI). */
const isolateLtr = (value: string) => `\u2066${value}\u2069`;
import {
  useResetAccountPasswordMutation,
  useChangeAccountPhoneRequestMutation,
  useChangeAccountPhoneVerifyMutation,
} from "../hooks/useProfileQueries";

/** Provider primary button (brand orange), shared by the account pages. */
export const accountBtnPrimary =
  "flex h-[var(--size-input-h)] items-center gap-2 rounded-[var(--radius-md)] " +
  "bg-[var(--color-brand-orange)] px-5 text-sm font-semibold text-white " +
  "shadow-[var(--shadow-provider-sm)] transition-colors duration-[var(--dur-fast)] " +
  "hover:bg-[var(--color-brand-orange-hover,#E3460F)] " +
  "disabled:cursor-not-allowed disabled:opacity-60";

/** Provider secondary (outlined) button, shared by the account pages. */
export const accountBtnSecondary =
  "flex h-[var(--size-input-h)] items-center gap-2 rounded-[var(--radius-md)] " +
  "border border-[var(--color-divider)] bg-[var(--color-surface)] " +
  "px-4 text-sm font-medium text-[var(--color-ink-body)] " +
  "transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-surface-2)] " +
  "disabled:cursor-not-allowed disabled:opacity-60";

interface AccountSecurityActionsProps {
  /** The account's current phone, sent as `oldPhoneNumber` and shown in the dialog. */
  currentPhone: string | null;
  /** Extra classes for both buttons (e.g. `w-full justify-center`). */
  buttonClassName?: string;
}

export function AccountSecurityActions({
  currentPhone,
  buttonClassName,
}: AccountSecurityActionsProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);
  const [phoneStep, setPhoneStep] = useState<"request" | "verify">("request");
  const [pendingNewPhone, setPendingNewPhone] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const resetPasswordMutation = useResetAccountPasswordMutation();
  const changePhoneRequestMutation = useChangeAccountPhoneRequestMutation();
  const changePhoneVerifyMutation = useChangeAccountPhoneVerifyMutation();

  const passwordForm = useForm<AccountResetPasswordFormValues>({
    resolver: zodResolver(accountResetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const phoneRequestForm = useForm<
    AccountChangePhoneRequestFormInput,
    unknown,
    AccountChangePhoneRequestFormValues
  >({
    resolver: zodResolver(accountChangePhoneRequestSchema),
    defaultValues: { newPhoneNumber: "" },
  });

  const phoneVerifyForm = useForm<
    AccountChangePhoneVerifyFormInput,
    unknown,
    AccountChangePhoneVerifyFormValues
  >({
    resolver: zodResolver(accountChangePhoneVerifySchema),
    defaultValues: { code: "" },
  });

  const closePasswordDialog = () => {
    setPasswordDialogOpen(false);
    passwordForm.reset({ newPassword: "", confirmPassword: "" });
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const onSubmitPassword = (data: AccountResetPasswordFormValues) => {
    resetPasswordMutation.mutate(data, {
      onSuccess: () => {
        toast.success(t("accountProfile.password.success"));
        closePasswordDialog();
      },
      onError: () => {
        toast.error(t("accountProfile.password.failed"));
      },
    });
  };

  const closePhoneDialog = () => {
    setPhoneDialogOpen(false);
    setPhoneStep("request");
    setPendingNewPhone("");
    phoneRequestForm.reset({ newPhoneNumber: "" });
    phoneVerifyForm.reset({ code: "" });
  };

  // The backend stores phones as 00966XXXXXXXXX (signup/login use the same
  // form), so the new number is sent that way; the old one is sent exactly as
  // GET /api/profile returned it.
  const onSubmitPhoneRequest = (data: AccountChangePhoneRequestFormValues) => {
    if (currentPhone && toLocalSaudiMobile(currentPhone) === data.newPhoneNumber) {
      phoneRequestForm.setError("newPhoneNumber", {
        message: "accountProfile.phone.errors.samePhone",
      });
      return;
    }
    const newPhoneNumber = toBackendSaudiMobile(data.newPhoneNumber);
    changePhoneRequestMutation.mutate(
      { oldPhoneNumber: currentPhone ?? "", newPhoneNumber },
      {
        onSuccess: () => {
          setPendingNewPhone(newPhoneNumber);
          setPhoneStep("verify");
        },
        onError: () => {
          toast.error(t("accountProfile.phone.requestFailed"));
        },
      },
    );
  };

  const onSubmitPhoneVerify = (data: AccountChangePhoneVerifyFormValues) => {
    changePhoneVerifyMutation.mutate(
      { newPhoneNumber: pendingNewPhone, code: data.code },
      {
        onSuccess: () => {
          toast.success(t("accountProfile.phone.success"));
          closePhoneDialog();
        },
        onError: () => {
          toast.error(t("accountProfile.phone.verifyFailed"));
        },
      },
    );
  };

  const handleResendCode = () => {
    changePhoneRequestMutation.mutate(
      { oldPhoneNumber: currentPhone ?? "", newPhoneNumber: pendingNewPhone },
      {
        onError: () => {
          toast.error(t("accountProfile.phone.requestFailed"));
        },
      },
    );
  };

  const secondaryBtn = buttonClassName
    ? `${accountBtnSecondary} ${buttonClassName}`
    : accountBtnSecondary;

  return (
    <>
      <button type="button" onClick={() => setPasswordDialogOpen(true)} className={secondaryBtn}>
        <KeyRound className="h-4 w-4" aria-hidden />
        {t("accountProfile.password.changeBtn")}
      </button>
      <button type="button" onClick={() => setPhoneDialogOpen(true)} className={secondaryBtn}>
        <Phone className="h-4 w-4" aria-hidden />
        {t("accountProfile.phone.changeBtn")}
      </button>

      {/* ── Change password dialog ────────────────────────────────────────── */}
      {passwordDialogOpen && (
        <ProviderDialog
          open={passwordDialogOpen}
          onOpenChange={(open) => (open ? setPasswordDialogOpen(true) : closePasswordDialog())}
          title={t("accountProfile.password.title")}
          size="sm"
          footer={
            <>
              <button type="button" onClick={closePasswordDialog} className={accountBtnSecondary}>
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={passwordForm.handleSubmit(onSubmitPassword)}
                disabled={resetPasswordMutation.isPending}
                className={accountBtnPrimary}
              >
                {resetPasswordMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <KeyRound className="h-4 w-4" aria-hidden />
                )}
                {t("common.save")}
              </button>
            </>
          }
        >
          <form
            onSubmit={passwordForm.handleSubmit(onSubmitPassword)}
            noValidate
            className="space-y-4"
          >
            <ProviderInput
              id="newPassword"
              type={showNewPassword ? "text" : "password"}
              label={t("accountProfile.password.newPassword")}
              hint={t("accountProfile.password.hint")}
              trailingIcon={
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={t("accountProfile.password.toggleVisibility")}
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden />
                  )}
                </button>
              }
              error={
                passwordForm.formState.errors.newPassword?.message
                  ? t(passwordForm.formState.errors.newPassword.message)
                  : undefined
              }
              {...passwordForm.register("newPassword")}
            />
            <ProviderInput
              id="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              label={t("accountProfile.password.confirmPassword")}
              trailingIcon={
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={t("accountProfile.password.toggleVisibility")}
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden />
                  )}
                </button>
              }
              error={
                passwordForm.formState.errors.confirmPassword?.message
                  ? t(passwordForm.formState.errors.confirmPassword.message)
                  : undefined
              }
              {...passwordForm.register("confirmPassword")}
            />
          </form>
        </ProviderDialog>
      )}

      {/* ── Change phone dialog (two-step OTP) ────────────────────────────── */}
      {phoneDialogOpen && (
        <ProviderDialog
          open={phoneDialogOpen}
          onOpenChange={(open) => (open ? setPhoneDialogOpen(true) : closePhoneDialog())}
          title={t("accountProfile.phone.title")}
          description={
            phoneStep === "verify"
              ? t("accountProfile.phone.codeSentNotice", {
                  phone: isolateLtr(formatSaudiMobile(pendingNewPhone) ?? pendingNewPhone),
                })
              : undefined
          }
          size="sm"
          footer={
            phoneStep === "request" ? (
              <>
                <button type="button" onClick={closePhoneDialog} className={accountBtnSecondary}>
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  onClick={phoneRequestForm.handleSubmit(onSubmitPhoneRequest)}
                  disabled={changePhoneRequestMutation.isPending}
                  className={accountBtnPrimary}
                >
                  {changePhoneRequestMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : null}
                  {t("accountProfile.phone.sendCode")}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setPhoneStep("request")}
                  className={accountBtnSecondary}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                  {t("accountProfile.phone.back")}
                </button>
                <button
                  type="button"
                  onClick={phoneVerifyForm.handleSubmit(onSubmitPhoneVerify)}
                  disabled={changePhoneVerifyMutation.isPending}
                  className={accountBtnPrimary}
                >
                  {changePhoneVerifyMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : null}
                  {t("accountProfile.phone.verify")}
                </button>
              </>
            )
          }
        >
          {phoneStep === "request" ? (
            <form
              onSubmit={phoneRequestForm.handleSubmit(onSubmitPhoneRequest)}
              noValidate
              className="space-y-4"
            >
              <p className="text-sm text-[var(--color-muted)]">
                {t("accountProfile.phone.currentPhone", {
                  phone: isolateLtr(formatSaudiMobile(currentPhone) ?? "—"),
                })}
              </p>
              <ProviderInput
                id="newPhoneNumber"
                type="tel"
                dir="ltr"
                inputMode="tel"
                autoComplete="tel"
                placeholder="5XXXXXXXX"
                label={t("accountProfile.phone.newPhoneNumber")}
                hint={t("accountProfile.phone.hint")}
                leadingIcon={<Phone className="h-4 w-4" aria-hidden />}
                error={
                  phoneRequestForm.formState.errors.newPhoneNumber?.message
                    ? t(phoneRequestForm.formState.errors.newPhoneNumber.message)
                    : undefined
                }
                {...phoneRequestForm.register("newPhoneNumber")}
              />
            </form>
          ) : (
            <form
              onSubmit={phoneVerifyForm.handleSubmit(onSubmitPhoneVerify)}
              noValidate
              className="space-y-4"
            >
              <ProviderInput
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                maxLength={6}
                label={t("accountProfile.phone.code")}
                error={
                  phoneVerifyForm.formState.errors.code?.message
                    ? t(phoneVerifyForm.formState.errors.code.message)
                    : undefined
                }
                {...phoneVerifyForm.register("code")}
              />
              <button
                type="button"
                onClick={handleResendCode}
                disabled={changePhoneRequestMutation.isPending}
                className="text-xs font-medium text-[var(--color-brand-orange)] hover:underline disabled:opacity-60"
              >
                {t("accountProfile.phone.resend")}
              </button>
            </form>
          )}
        </ProviderDialog>
      )}
    </>
  );
}
