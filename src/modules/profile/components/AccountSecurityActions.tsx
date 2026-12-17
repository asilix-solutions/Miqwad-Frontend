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
import { Phone, KeyRound, Eye, EyeOff, Loader2 } from "lucide-react";
import { useToast } from "@shared/components/ui/toastContext";
import { ProviderDialog, ProviderInput } from "@shared/provider-ui";
import {
  accountResetPasswordSchema,
  type AccountResetPasswordFormValues,
} from "../schemas/accountProfile.schemas";
import { ChangePhoneDialog } from "./ChangePhoneDialog";
import { accountBtnPrimary, accountBtnSecondary } from "./accountButtons";
import { useResetAccountPasswordMutation } from "../hooks/useProfileQueries";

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
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const resetPasswordMutation = useResetAccountPasswordMutation();

  const passwordForm = useForm<AccountResetPasswordFormValues>({
    resolver: zodResolver(accountResetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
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
        <ChangePhoneDialog currentPhone={currentPhone} onClose={() => setPhoneDialogOpen(false)} />
      )}
    </>
  );
}
