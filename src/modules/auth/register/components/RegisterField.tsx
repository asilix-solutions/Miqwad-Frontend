/**
 * @file Field wrapper for the auth signup screens: label, optional hint,
 * inline error — styled exactly like the existing provider signup form
 * (RegisterProviderShell) so the dealer wizard looks the same.
 *
 * Error text comes from `registerFieldErrorText` (Zod keys translated,
 * server messages verbatim).
 */

import type { ReactNode } from "react";
import type { FieldError } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { registerFieldErrorText } from "./registerFieldStyles";

interface RegisterFieldProps {
  id: string;
  label: string;
  /** Marks the field optional next to its label. */
  optional?: boolean;
  hint?: string;
  error?: FieldError;
  className?: string;
  children: ReactNode;
}

export function RegisterField({
  id,
  label,
  optional,
  hint,
  error,
  className,
  children,
}: RegisterFieldProps) {
  const { t } = useTranslation();
  const errorText = registerFieldErrorText(error, t);

  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="txt-caption font-main mb-[var(--space-1)] block text-start font-[var(--fw-ibm-medium)] text-[#0F1222]"
      >
        {label}
        {optional && (
          <span className="font-normal text-[#7A7E95]"> ({t("auth.dealerSignup.optional")})</span>
        )}
      </label>
      {children}
      {errorText ? (
        <p
          id={`${id}-error`}
          role="alert"
          dir={error?.type === "server" ? "auto" : undefined}
          className="txt-caption font-main mt-[var(--space-1)] text-start text-[#E3460F]"
        >
          {errorText}
        </p>
      ) : (
        hint && (
          <p
            id={`${id}-hint`}
            className="txt-caption font-main mt-[var(--space-1)] text-start text-[#7A7E95]"
          >
            {hint}
          </p>
        )
      )}
    </div>
  );
}
