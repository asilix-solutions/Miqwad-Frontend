/**
 * @file Inline email-OTP verify phase shown after a successful provider
 * signup (generic form and dealer wizard). The backend issues no token on
 * register, so the account must be verified before the user can log in.
 * Moved out of RegisterProviderShell unchanged so both flows share it.
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@shared/components/ui/toastContext";
import { OtpInput } from "../../components/OtpInput";
import { isInvalidOtpError } from "../../api/auth.adapter";
import { useVerifyEmailOtpMutation } from "../../hooks/useAuthMutations";

export function RegisterVerifyEmailPanel({ email }: { email: string | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState(false);
  const verifyEmailOtpMutation = useVerifyEmailOtpMutation();

  const onVerifySubmit = async (code: string) => {
    if (!email || code.length !== 6) return;
    setOtpError(false);
    try {
      await verifyEmailOtpMutation.mutateAsync({ email, otp: code });
      toast.success(t("auth.verifyEmail.successToast"));
      navigate("/login", { replace: true, state: { registeredEmail: email } });
    } catch (err) {
      if (isInvalidOtpError(err)) {
        setOtpError(true);
      } else {
        toast.error(t("auth.verifyEmail.title"), err instanceof Error ? err.message : undefined);
      }
    }
  };

  return (
    <>
      {/* Title + subtitle (email shown read-only for confirmation) */}
      <h2 className="txt-display-m font-main text-center font-[var(--fw-ibm-bold)] text-[#0F1222]">
        {t("auth.verifyEmail.title")}
      </h2>
      <p className="txt-subtitle font-main mt-[var(--space-2)] text-center text-[#7A7E95]">
        {t("auth.verifyEmail.subtitle", { email: email ?? "" })}
      </p>

      <div className="mt-[var(--space-8)]">
        <label className="txt-caption font-main mb-[var(--space-2)] block text-center font-[var(--fw-ibm-medium)] text-[#0F1222]">
          {t("auth.verifyEmail.otpLabel")}
        </label>
        <OtpInput
          length={6}
          value={otp}
          onChange={(next) => {
            setOtp(next);
            setOtpError(false);
          }}
          onComplete={onVerifySubmit}
          disabled={verifyEmailOtpMutation.isPending}
          invalid={otpError}
          autoFocus={Boolean(email)}
        />
        {otpError && (
          <p className="txt-caption font-main mt-[var(--space-2)] text-center text-[#E3460F]">
            {t("auth.verifyEmail.errors.invalidOtp")}
          </p>
        )}
      </div>

      <Button
        type="button"
        disabled={verifyEmailOtpMutation.isPending || otp.length !== 6}
        onClick={() => void onVerifySubmit(otp)}
        block
        className="mt-[var(--space-6)]"
      >
        {verifyEmailOtpMutation.isPending && <Loader2 size={18} className="animate-spin" />}
        {t("auth.verifyEmail.submitButton")}
      </Button>

      {/* Resend — rendered but disabled until the backend adds a resend endpoint. */}
      {/* TODO(backend): wire to a resend-verification endpoint when it exists. */}
      <Button type="button" variant="outline" disabled block className="mt-[var(--space-3)]">
        {t("auth.verifyEmail.resendButton")}
      </Button>
      <p className="txt-caption font-main mt-[var(--space-2)] text-center text-[#7A7E95]">
        {t("auth.verifyEmail.resendDisabledHint")}
      </p>
    </>
  );
}
