/**
 * @file Inline email-OTP verify step. Shown after a successful dealer signup
 * and on /login when the backend refuses an unverified account. The backend
 * issues no token here, so the parent decides where `onDone` leads (always
 * back to the login form).
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@shared/components/ui/toastContext";
import { OtpInput } from "../../components/OtpInput";
import { isInvalidOtpError } from "../../api/auth.adapter";
import { useResendEmailOtpMutation, useVerifyEmailOtpMutation } from "../../hooks/useAuthMutations";
import { useResendTimer } from "../../hooks/useResendTimer";

const RESEND_COOLDOWN_SECONDS = 60;

interface RegisterVerifyEmailPanelProps {
  email: string;
  /** False when no code was sent just now, so Resend is available at once. */
  codeJustSent?: boolean;
  /** Email verified, or the user chose to go to the login form. */
  onDone: () => void;
}

export function RegisterVerifyEmailPanel({
  email,
  codeJustSent = true,
  onDone,
}: RegisterVerifyEmailPanelProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState(false);
  const [isCooldownActive, setIsCooldownActive] = useState(codeJustSent);
  const { seconds, reset, isFinished } = useResendTimer(RESEND_COOLDOWN_SECONDS);
  const verifyMutation = useVerifyEmailOtpMutation();
  const resendMutation = useResendEmailOtpMutation();

  const isWaiting = isCooldownActive && !isFinished;
  const waitTime = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  const onVerifySubmit = async (code: string) => {
    if (code.length !== 6) return;
    setOtpError(false);
    try {
      await verifyMutation.mutateAsync({ email, otp: code });
      toast.success(t("auth.verifyEmail.successToast"));
      onDone();
    } catch (err) {
      if (isInvalidOtpError(err)) {
        setOtpError(true);
      } else {
        toast.error(
          t("auth.verifyEmail.verifyFailed"),
          err instanceof Error ? err.message : undefined,
        );
      }
    }
  };

  const onResend = async () => {
    try {
      await resendMutation.mutateAsync({ email });
      setOtp("");
      setOtpError(false);
      setIsCooldownActive(true);
      reset();
      toast.success(t("auth.verifyEmail.resentToast"));
    } catch (err) {
      toast.error(
        t("auth.verifyEmail.resendFailed"),
        err instanceof Error ? err.message : undefined,
      );
    }
  };

  return (
    <>
      {/* Title + subtitle (email shown read-only for confirmation) */}
      <h2 className="txt-display-m font-main text-center font-[var(--fw-ibm-bold)] text-[#0F1222]">
        {t("auth.verifyEmail.title")}
      </h2>
      <p className="txt-subtitle font-main mt-[var(--space-2)] text-center text-[#7A7E95]">
        {t("auth.verifyEmail.subtitle", { email })}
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
          disabled={verifyMutation.isPending}
          invalid={otpError}
          autoFocus
        />
        {otpError && (
          <p className="txt-caption font-main mt-[var(--space-2)] text-center text-[#E3460F]">
            {t("auth.verifyEmail.errors.invalidOtp")}
          </p>
        )}
      </div>

      <Button
        type="button"
        disabled={verifyMutation.isPending || otp.length !== 6}
        onClick={() => void onVerifySubmit(otp)}
        block
        className="mt-[var(--space-6)]"
      >
        {verifyMutation.isPending && <Loader2 size={18} className="animate-spin" />}
        {t("auth.verifyEmail.submitButton")}
      </Button>

      <Button
        type="button"
        variant="outline"
        disabled={isWaiting || resendMutation.isPending || verifyMutation.isPending}
        onClick={() => void onResend()}
        block
        className="mt-[var(--space-3)]"
      >
        {resendMutation.isPending && <Loader2 size={18} className="animate-spin" />}
        {isWaiting
          ? t("auth.otp.resendTimer", { time: waitTime })
          : t("auth.verifyEmail.resendButton")}
      </Button>

      <button
        type="button"
        onClick={onDone}
        className="txt-caption font-main mt-[var(--space-4)] font-[var(--fw-ibm-semibold)] text-[var(--color-brand-orange)] hover:underline"
      >
        {t("auth.verifyEmail.backToLogin")}
      </button>
    </>
  );
}
