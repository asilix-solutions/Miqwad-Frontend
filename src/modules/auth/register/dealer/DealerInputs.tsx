/**
 * @file Form controls for the dealer signup wizard. All read the wizard's
 * RHF context and reuse the auth signup field styling (RegisterField).
 * Numeric controls convert Arabic-Indic digits to Western 0-9 as the user
 * types (owner rule) and cap length to the backend's exact sizes.
 */

import { useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@shared/lib/utils";
import { PasswordStrengthMeter } from "@shared/components/ui/PasswordStrengthMeter";
import { RegisterField } from "../components/RegisterField";
import {
  registerFieldAria,
  registerInputClass,
  registerInputInvalidClass,
} from "../components/registerFieldStyles";
import type { DealerFieldName, DealerRegisterFormValues } from "./dealerRegisterSchema";
import {
  formatIbanForDisplay,
  normalizeIban,
  SAUDI_IBAN_LENGTH,
  sanitizeDigits,
  sanitizeLocalMobile,
} from "./dealerRegisterFormat";

type TextFieldName = {
  [K in DealerFieldName]: DealerRegisterFormValues[K] extends string ? K : never;
}[DealerFieldName];

const fieldId = (name: string) => `dealer-${name}`;

interface BaseProps {
  name: TextFieldName;
  label: string;
  placeholder?: string;
  hint?: string;
  optional?: boolean;
  className?: string;
}

export function DealerTextInput({
  name,
  label,
  placeholder,
  hint,
  optional,
  className,
  type = "text",
  autoComplete,
  maxLength,
}: BaseProps & { type?: "text" | "email"; autoComplete?: string; maxLength?: number }) {
  const { register, formState } = useFormContext<DealerRegisterFormValues>();
  const error = formState.errors[name];
  const id = fieldId(name);
  return (
    <RegisterField
      id={id}
      label={label}
      hint={hint}
      optional={optional}
      error={error}
      className={className}
    >
      <input
        {...registerFieldAria(id, error, Boolean(hint))}
        type={type}
        autoComplete={autoComplete}
        maxLength={maxLength}
        placeholder={placeholder}
        className={cn(registerInputClass, error && registerInputInvalidClass)}
        {...register(name)}
      />
    </RegisterField>
  );
}

/** Fixed-length digit field (CR, VAT, building/postal/additional numbers). */
export function DealerDigitsInput({
  name,
  label,
  placeholder,
  hint,
  className,
  length,
}: BaseProps & { length: number }) {
  const { control } = useFormContext<DealerRegisterFormValues>();
  const id = fieldId(name);
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <RegisterField
          id={id}
          label={label}
          hint={hint}
          error={fieldState.error}
          className={className}
        >
          <input
            {...registerFieldAria(id, fieldState.error, Boolean(hint))}
            ref={field.ref}
            name={field.name}
            value={field.value}
            onBlur={field.onBlur}
            onChange={(e) => field.onChange(sanitizeDigits(e.target.value, length))}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={length}
            placeholder={placeholder}
            className={cn(
              registerInputClass,
              "tabular-nums",
              fieldState.error && registerInputInvalidClass,
            )}
          />
        </RegisterField>
      )}
    />
  );
}

/** Saudi mobile with a fixed +966 prefix; accepts pasted 05… / 9665… forms. */
export function DealerPhoneInput({ label, optional }: { label: string; optional?: boolean }) {
  const { t } = useTranslation();
  const { control } = useFormContext<DealerRegisterFormValues>();
  const id = fieldId("phone");
  return (
    <Controller
      control={control}
      name="phone"
      render={({ field, fieldState }) => (
        <RegisterField id={id} label={label} optional={optional} error={fieldState.error}>
          <div
            className={cn(
              "flex h-[var(--size-input-h)] items-center gap-3 rounded-[var(--radius-md)] bg-white px-[var(--space-4)] transition-all duration-200 focus-within:ring-2 focus-within:ring-[var(--color-brand-orange)]/20",
              fieldState.error && registerInputInvalidClass,
            )}
          >
            <span
              className="txt-body font-main shrink-0 font-[var(--fw-ibm-medium)] text-[#0F1222]"
              dir="ltr"
            >
              {t("auth.countryCode")}
            </span>
            <span className="h-6 w-px shrink-0 bg-[#ECECF1]" aria-hidden />
            <input
              {...registerFieldAria(id, fieldState.error)}
              ref={field.ref}
              name={field.name}
              value={field.value}
              onBlur={field.onBlur}
              onChange={(e) => field.onChange(sanitizeLocalMobile(e.target.value))}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder={t("auth.phonePlaceholder")}
              className="txt-body font-main min-w-0 flex-1 border-0 bg-transparent text-[#0F1222] tabular-nums outline-none placeholder:text-[#7A7E95]"
            />
          </div>
        </RegisterField>
      )}
    />
  );
}

export function DealerPasswordInput({
  name,
  label,
  placeholder,
  showStrength,
}: {
  name: "password" | "confirmPassword";
  label: string;
  placeholder: string;
  showStrength?: boolean;
}) {
  const { t } = useTranslation();
  const { register, formState, control } = useFormContext<DealerRegisterFormValues>();
  const [visible, setVisible] = useState(false);
  const value = useWatch({ control, name });
  const error = formState.errors[name];
  const id = fieldId(name);
  return (
    <RegisterField id={id} label={label} error={error}>
      <div className="relative">
        <input
          {...registerFieldAria(id, error)}
          type={visible ? "text" : "password"}
          placeholder={placeholder}
          autoComplete="new-password"
          className={cn(registerInputClass, "pe-11", error && registerInputInvalidClass)}
          {...register(name)}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={t(visible ? "auth.login.hidePassword" : "auth.login.showPassword")}
          className="absolute end-4 top-1/2 -translate-y-1/2 text-[#7A7E95] transition-colors hover:text-[#0F1222]"
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {showStrength && <PasswordStrengthMeter password={value} />}
    </RegisterField>
  );
}

/**
 * IBAN: stored normalized ("SA" + 22 digits, uppercase, no spaces) and shown
 * grouped in 4s while typing. Accepts pasted values with spaces/lowercase.
 */
export function DealerIbanInput({ label, hint }: { label: string; hint: string }) {
  const { t } = useTranslation();
  const { control } = useFormContext<DealerRegisterFormValues>();
  const id = fieldId("iban");
  // 24 chars + 5 separating spaces in the grouped display.
  const displayMax = SAUDI_IBAN_LENGTH + 5;
  return (
    <Controller
      control={control}
      name="iban"
      render={({ field, fieldState }) => (
        <RegisterField id={id} label={label} hint={hint} error={fieldState.error}>
          <input
            {...registerFieldAria(id, fieldState.error, true)}
            ref={field.ref}
            name={field.name}
            value={formatIbanForDisplay(field.value)}
            onBlur={field.onBlur}
            onChange={(e) => field.onChange(normalizeIban(e.target.value))}
            type="text"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            maxLength={displayMax}
            placeholder={t("auth.dealerSignup.bank.ibanPlaceholder")}
            className={cn(
              registerInputClass,
              "tracking-wide tabular-nums rtl:text-right",
              fieldState.error && registerInputInvalidClass,
            )}
          />
        </RegisterField>
      )}
    />
  );
}
